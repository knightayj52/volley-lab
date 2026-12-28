// Two isolated browser stores, mocked GIS and an in-memory Drive. No real media or credentials.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const site='http://localhost:8080/volley-lab/',root=path.resolve(__dirname,'..');
const store=[],errors=[],uploads=new Map();
let seq=0,fail=false;
const fresh=(user,meta,bytes)=>{const f={...meta,id:'id'+(++seq),createdTime:new Date(Date.now()+seq).toISOString(),shared:false,ownedByMe:true,size:String(bytes.length)};
 store.push({user,f,bytes});return f};
async function device(browser,width,published=false){
 const context=await browser.newContext({viewport:{width,height:850}});
 let user='red';
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-expose-headers':'Location','access-control-allow-methods':'GET,POST,PUT,OPTIONS'};
  const json=obj=>route.fulfill({headers,json:obj});
  if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
  if(published&&req.url()===site+'config.js')return route.fulfill({contentType:'text/javascript',body:"window.VOLLEY_GOOGLE={clientId:'654321-localtest.apps.googleusercontent.com'};"});
  if(url.origin==='https://accounts.google.com')return route.fulfill({contentType:'text/javascript',body:`
  window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient:o=>({requestAccessToken:()=>o.callback({access_token:'mock',expires_in:3600})})}}};`});
  if(url.hostname==='openidconnect.googleapis.com')return json({email:user+'@example.invalid',sub:user});
  if(url.hostname==='www.googleapis.com'){
   const id=url.pathname.split('/').at(-1),type=url.searchParams.get('uploadType');
   if(url.searchParams.has('spaces')){
    const q=url.searchParams.get('q'),role=q.match(/value='([^']+)'/)[1];
    const all=store.filter(v=>v.user===user&&v.f.appProperties.volleyLab===role).map(v=>v.f);
    const i=Number(url.searchParams.get('pageToken')||0);
    return json({files:all.slice(i,i+2),nextPageToken:all.length>i+2?String(i+2):undefined});
   }
   if(type==='resumable'){
    uploads.set(user,req.postDataJSON());
    return route.fulfill({headers:{...headers,location:'https://www.googleapis.com/upload/drive/v3/files/session'},status:200});
   }
   if(id==='session')return json(fresh(user,uploads.get(user),req.postDataBuffer()));
   if(type==='multipart'){
    if(fail)return route.fulfill({headers,status:500});
    const parts=req.postData().split('Content-Type: application/json; charset=UTF-8\r\n\r\n').slice(1).map(x=>x.split('\r\n--')[0]);
    const meta=JSON.parse(parts[0]);assert(!parts[1].includes('access_token'));assert(!meta.parents.includes('shared'));
    return json(fresh(user,meta,Buffer.from(parts[1])));
   }
   if(req.method()==='POST')return json(fresh(user,req.postDataJSON(),Buffer.alloc(0)));
   const src=store.find(v=>v.user===user&&v.f.id===id);
   if(!src)return route.fulfill({headers,status:404});
   return url.searchParams.has('alt')?route.fulfill({headers,body:src.bytes,contentType:src.f.mimeType}):json(src.f);
  }
  const file=req.url().slice(site.length)||'index.html';
  if(req.url().startsWith(site)&&/^[\w.-]+$/.test(file)&&fs.existsSync(path.join(root,file)))return route.fulfill({path:path.join(root,file)});
  errors.push(req.url());return route.abort();
 });
 const page=await context.newPage();page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(site);await page.click('#expertMode');
 const click=q=>page.locator(q).click(),wait=t=>page.waitForFunction(t=>document.querySelector('#vaultNote').textContent.includes(t),t);
 if(published){
  assert(await page.locator('#settings').isHidden());
  assert.equal(await page.locator('#drive').innerText(),'내 영상 열기');
  assert(await page.locator('#driveInfo').isVisible());
 }else{
 await click('#settings');
 for(const [k,v] of Object.entries({clientId:'654321-localtest.apps.googleusercontent.com',apiKey:'AIza'+'Q'.repeat(35),projectNumber:'654321'}))await page.locator('#'+k).fill(v);
 await click('#applyConfig');}
 await page.waitForFunction(()=>!!window.google);
 await page.evaluate(()=>{
  ctx.drawImage=()=>{};
  openVideo=async file=>{
   const a=s=clips[idx]=blank(idx);a.n=90;a.name=file.name;a.file=file;
   Object.defineProperties(a.v,{videoWidth:{value:600},videoHeight:{value:500},duration:{value:3}});
   refresh();return a;
  };
 });
 await click('#login');await wait('동기화 완료');
 const login=async name=>{await click('#logout');user=name;await click('#login');await wait('동기화 완료')};
 const count=()=>page.evaluate(()=>vault.history().length);
 const edit=n=>page.evaluate(n=>{s.data.marks=[0,4,8,11,15,n];refresh()},n);
 const show=async()=>{await click('#hubOpen');await wait('동기화 완료')};
 const load=async()=>{await show();await page.getByRole('button',{name:'A 열기'}).first().click();await wait('복원했습니다')};
 return {page,click,wait,count,edit,show,load,login};
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--disable-gpu','--disable-dev-shm-usage']});
 try{
  const a=await device(b,1100);
  await a.page.evaluate(()=>openVideo(new File(['abc'],'test.mp4',{type:'video/mp4'})));
  await a.page.evaluate(()=>s.data.auto={frames:81,balls:12,jumps:1,near:true});await a.click('#simpleMode');
  await a.edit(25);await a.click('#putMovie');await a.wait('원본 저장 완료');
  await a.click('#saveNow');await a.wait('분석 저장 완료');assert.equal(await a.count(),1);
  const d=await device(b,360,true);assert.equal(await d.count(),1);
  await d.click('#drive');await d.wait('동기화 완료');assert(await d.page.locator('#hub').isVisible());
  await d.click('#hub [data-close]');
  await d.click('#simpleMode');await d.load();assert.equal(await d.page.evaluate(()=>M(s)[5]),25);
  assert.match(await d.page.innerText('#autoBody'),/81 \/ 90/);await d.click('#expertMode');await a.click('#expertMode');
  await d.edit(28);await d.click('#autoDrive');await d.wait('분석 저장 완료');
  assert.equal(await d.count(),1);assert.equal(store.filter(v=>v.f.appProperties.kind==='movie').length,1);
  await a.edit(30);await a.click('#saveNow');await a.wait('동시 수정');assert.equal(await a.count(),0);
  await d.show();assert.equal(await d.page.getByText('이 버전 선택').count(),2);
  await d.page.getByText('이 버전 선택').last().click();await d.wait('복구본');
  assert.equal(await d.count(),1);
  await d.page.getByText('목표와 훈련 계획').click();
  await d.page.locator('#targetValue').fill('0.8');await d.click('#putGoal');await d.wait('목표를 Drive');
  assert(await d.page.evaluate(()=>document.querySelector('#hub').scrollWidth<=document.querySelector('#hub').clientWidth+1));
  if(process.env.VOLLEY_SHOTS)await d.page.screenshot({path:'/tmp/hub30.png'});
  const backup=d.page.waitForEvent('download');await d.click('#summaryBackup');
  const bytes=fs.readFileSync(await (await backup).path());assert.equal(JSON.parse(bytes).entries.length,1);
  const pdf=d.page.waitForEvent('download');await d.click('#growthPDF');assert(fs.readFileSync(await (await pdf).path()).length>10000);
  await d.page.locator('#hubPlayer').selectOption('2');assert.equal(await d.count(),0);
  await d.page.locator('#recoverSummary').setInputFiles({name:'growth.json',mimeType:'application/json',buffer:bytes});
  await d.page.waitForFunction(()=>vault.history().length===1);
  await d.click('#hub [data-close]');await d.login('blue');assert.equal(await d.count(),0);
  assert(await d.page.evaluate(()=>!s.file&&localStorage.length===0));
  await a.load();assert.equal(await a.page.evaluate(()=>M(s)[5]),28);
  await a.edit(31);fail=true;await a.click('#saveNow');await a.wait('저장 실패');fail=false;
  assert.equal(await a.count(),1);
  await a.click('#saveNow');await a.wait('분석 저장 완료');assert.equal(await a.count(),1);
  await a.click('#splitTry');await a.click('#saveNow');await a.wait('분석 저장 완료');assert.equal(await a.count(),2);
  assert.deepEqual(errors,[]);
  console.log('PASS two browser contexts · upload, auto save, linked restore, pagination, conflict, version recovery, goals, mobile, PDF, backup, isolation, failure/retry, new attempt');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
