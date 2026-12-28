// Isolated Playwright context. Fulfil only local files, stub GIS, never send requests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const url='http://localhost:8080/volley-lab/';
const fixture={clientId:'654321-localtest.apps.googleusercontent.com',apiKey:'AIza'+'Q'.repeat(35),projectNumber:'654321'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--disable-gpu','--disable-dev-shm-usage']});
 try {
 const context=await browser.newContext({viewport:{width:1280,height:860},locale:'ko-KR'});
 const outbound=[],errors=[];
 await context.route('**/*',route=>{
  const target=route.request().url();
  if(target==='https://accounts.google.com/gsi/client')return route.fulfill({contentType:'text/javascript',body:`
  window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient(o){return {
   requestAccessToken(){o.callback({access_token:'local-simulated-session',expires_in:3600})}
  }}}}};`});
  if(target==='https://openidconnect.googleapis.com/v1/userinfo')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization'},json:{sub:'fake',email:'test@example.invalid'}});
  if(target.startsWith('https://www.googleapis.com/drive/v3/files?spaces='))return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization'},json:{files:[]}});
  const name=target.slice(url.length)||'index.html';
  if(target.startsWith(url)&&/^[\w.-]+$/.test(name)&&fs.existsSync(path.join(root,name)))
    return route.fulfill({path:path.join(root,name)});
  outbound.push(target.split('?')[0]);return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.name+': '+e.message));
 page.setDefaultTimeout(4000);
 const click=selector=>page.locator(selector).click();
 const el=selector=>page.locator(selector);
 const wait=async()=>{await page.waitForFunction(()=>!document.querySelector('#settings').disabled);assert.deepEqual(errors,[])};
 const reload=async()=>{await page.reload();await wait()};
 const submit=async()=>{await click('#applyConfig');await el('#setup').waitFor({state:'hidden'})};
 const fill=async()=>{for(const [id,v] of Object.entries(fixture))await el('#'+id).fill(v)};
 const saved=async()=>page.evaluate(async()=>!!await deviceSettings.read());
 const state=async text=>assert.ok((await el('#connection').innerText()).includes(text));
 const reset=async()=>{page.once('dialog',d=>d.accept());await click('#resetConfig');await el('#setup').waitFor({state:'hidden'})};
 const shot=async name=>{if(process.env.VOLLEY_SHOTS)await page.screenshot({path:path.join(process.env.VOLLEY_SHOTS,name+'.png')})};
 await page.goto(url);await wait();await state('설정 필요');
 await shot('desktop');
 await click('#settings');assert(!await el('#remember').isChecked());
 await fill();await el('#projectNumber').fill('444444');await click('#applyConfig');
 assert(await el('#configError').isVisible());assert(!await saved());
 await fill();await submit();await state('이 탭');assert(!await saved());
 await reload();await state('설정 필요');
 await click('#settings');await fill();await el('#remember').check();await submit();
 assert(await saved());await state('저장됨');
 await reload();await state('저장됨');await state('로그인 전');
 await page.waitForFunction(()=>!!window.google);await click('#login');
 await el('#driveStatus').waitFor({state:'visible'});await state('로그인됨');
 await click('#settings');
 for(const id of Object.keys(fixture)){
  assert.equal(await el('#'+id).getAttribute('type'),'password');
  assert.equal(await el('#'+id).inputValue(),'');
 }
 assert(await el('#remember').isChecked());
 await click('#dismiss');
 const safe=await page.evaluate(async()=>{
   const row=await new Promise((ok,no)=>{
    const req=indexedDB.open('volley-lab:settings');
    req.onsuccess=()=>{const db=req.result,read=db.transaction('preferences').objectStore('preferences').get('google');
     read.onsuccess=()=>ok(read.result);read.onerror=no;db.close()};
   });
   const values=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv},row.key,row.data)));
   return row.key.extractable===false&&Object.keys(values).sort().join(',')==='apiKey,clientId,projectNumber'
    &&localStorage.length===0&&sessionStorage.length===0&&Object.keys(row).sort().join(',')==='data,iv,key';
 });
 assert(safe);
 await click('#logout');await state('저장됨');await state('로그인 전');
 await reload();await click('#settings');await el('#remember').uncheck();
 page.once('dialog',d=>d.accept());await submit();assert(!await saved());await state('이 탭');
 await click('#settings');await el('#remember').check();await submit();assert(await saved());
 await click('#settings');await reset();assert(!await saved());await reload();await state('설정 필요');
 console.log('PASS browser · opt-in, invalid config, reload, masked fields, encrypted settings only, mocked login, logout, opt-out and reset');
 // Public defaults take precedence even when IndexedDB is unavailable.
 const fresh=await context.newPage();
 fresh.on('pageerror',e=>errors.push(e.message));
 await fresh.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('public read')}}));
 await fresh.route(url+'config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.VOLLEY_GOOGLE='+JSON.stringify({...fixture,projectNumber:''})}));
 await fresh.goto(url);await fresh.waitForFunction(()=>window.google!==undefined);
 assert(await fresh.locator('#settings').isHidden());
 assert.equal(await fresh.locator('#drive').innerText(),'Drive에서 열기');
 await fresh.locator('#login').click();await fresh.locator('#driveStatus').waitFor({state:'visible'});
 assert(await fresh.locator('#setup').isHidden());
 await fresh.goto(url+'setup.html');
 assert((await fresh.locator('#publicState').innerText()).includes('선택기 설정이 있습니다'));
 assert(!(await fresh.locator('body').innerText()).includes(fixture.clientId));
 await fresh.close();
 console.log('PASS public site config, derived project number, no device setup, no IndexedDB dependency, masked operator check');
 // Corruption and storage restrictions must not block tab-only use.
 await page.evaluate(()=>new Promise(resolve=>{
  const req=indexedDB.open('volley-lab:settings');
  req.onsuccess=()=>{const db=req.result,tx=db.transaction('preferences','readwrite');tx.objectStore('preferences').put({data:42},'google');tx.oncomplete=()=>resolve();db.close()};
 }));
 await reload();await click('#settings');assert(await el('#storageNote').isVisible());await reset();
 await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}}));
 await reload();await click('#settings');assert(await el('#storageNote').isVisible());
 await fill();await el('#remember').check();await click('#applyConfig');await el('#configError').waitFor({state:'visible'});
 await el('#remember').uncheck();await submit();await state('이 탭');
 console.log('PASS browser · invalid stored data, blocked storage, tab fallback');
 await page.close();
 const ui=await context.newPage();ui.on('pageerror',e=>errors.push(e.message));await ui.goto(url);await ui.click('#expertMode');
 for(const width of [320,375,390,768,1280]){
  await ui.setViewportSize({width,height:812});
  await ui.locator('#settings').click();
  assert(await ui.evaluate(()=>document.querySelector('#setup').scrollWidth<=document.querySelector('#setup').clientWidth+1));
  if(width===390&&process.env.VOLLEY_SHOTS)await ui.screenshot({path:path.join(process.env.VOLLEY_SHOTS,'dialog.png')});
  await ui.locator('#dismiss').click();
  for(const n of [1,2,3,0]){
   await ui.locator('#tabs button').nth(n).click();
   assert(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
  }
  if(width===390&&process.env.VOLLEY_SHOTS)await ui.screenshot({path:path.join(process.env.VOLLEY_SHOTS,'mobile.png')});
 }
 await ui.locator('#openDemo').click();
 assert.equal(await ui.locator('#demoJumpLabel').innerText(),'-80 ms');
 assert.equal(await ui.locator('#demoTurnLabel').innerText(),'+70 ms');
 await ui.locator('#demoTurn').press('Home');
 assert.equal(await ui.locator('#demoPeaks b').first().innerText(),'어깨');
 await ui.locator('#demoJump').press('End');
 assert.equal(await ui.locator('#demoJumpLabel').innerText(),'+90 ms');
 if(process.env.VOLLEY_SHOTS)await ui.screenshot({path:path.join(process.env.VOLLEY_SHOTS,'demo.png')});
 await ui.locator('#demoSheet [data-close]').click();
 assert.equal(await ui.evaluate(()=>s.n),0);
 // Exercise the inspector using coordinate-only input. No media is loaded.
 await ui.setViewportSize({width:375,height:812});
 await ui.evaluate(()=>{
   const q=(x,y)=>({x,y});
   ctx.drawImage=()=>{};
   Object.defineProperties(s.v,{videoWidth:{value:600},videoHeight:{value:560},duration:{value:2}});
   s.n=60;
   for(let f=0;f<60;f++){
    const lift=f>=15&&f<33?30+60*(1-((f-24)/9)**2):0;
    const y=300-lift+(f===12?25:0);
    s.data.points[f]={8:q(180,y),9:q(220,y),12:q(f===7?90:175,500-lift),13:q(225,500-lift),
      3:q(220,195),5:f===19?q(250,170):q(220,160),7:q(220,125+(f-25)**2)};
   }
   refresh();
 });
 await ui.locator('#suggest').click();
 assert.equal(await ui.locator('#proposalList button').count(),6);
 await ui.locator('[data-review="4"]').click();
 assert((await ui.locator('#time').innerText()).includes('26 / 60'));
 await ui.locator('#accept').click();
 assert((await ui.locator('#spikeMetrics').innerText()).includes('60 px'));
 await ui.locator('#peak').click();assert((await ui.locator('#time').innerText()).includes('25 / 60'));
 await ui.locator('#loopStart').click();await ui.locator('#next').click();
 await ui.locator('#loopEnd').click();assert.equal(await ui.locator('#repeat').getAttribute('aria-pressed'),'true');
 await ui.evaluate(()=>seek(7));
 await ui.locator('#setRelease').click();
 await ui.evaluate(()=>seek(19));
 await ui.locator('#setTop').click();
 assert((await ui.locator('#syncReadout').innerText()).includes('-133 ms'));
 await ui.locator('#events button').filter({hasText:'릴리스'}).click();
 assert.equal(await ui.evaluate(()=>s.f),7);
 await ui.locator('#studio details summary').nth(1).click();
 for(const [f,id] of [[7,'leftStep'],[10,'rightStep'],[12,'leftStep']]){
  await ui.evaluate(f=>seek(f),f);
  await ui.locator('#'+id).click();
 }
 assert((await ui.locator('#stepReadout').innerText()).includes('135 px'));
 await ui.locator('#detailHand summary').click();
 await ui.locator('#radius').fill('20');await ui.locator('#radius').press('Tab');
 assert.equal(await ui.evaluate(()=>s.data.radius),20);
 await ui.evaluate(()=>{
  for(let f=0;f<26;f++){
   const p=P(s,f);p[2]={x:170,y:195};
   for(const [k,mid] of [[8,12],[2,18]]){
    const rad=1/(1+Math.exp(mid-f));
    p[k].world=[0,0,0];p[k+1].world=[.3*Math.cos(rad),0,.3*Math.sin(rad)];
   }
  }
  refresh();
 });
 assert((await ui.locator('#axisNote').innerText()).includes('수평 회전'));
 await ui.locator('#peaks button').filter({hasText:'어깨'}).click();
 assert.equal(await ui.evaluate(()=>s.f),18);
 await ui.locator('#motionChart').click();
 if(process.env.VOLLEY_SHOTS)await ui.locator('#studio').screenshot({path:path.join(process.env.VOLLEY_SHOTS,'studio.png')});
 console.log('PASS browser · interactive sandbox, release, apex, timeline, feet, ball radius, rotation peak and graph seek');
 for(const width of [320,375,390,768,1280]){
  await ui.setViewportSize({width,height:812});
  assert(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'analysis overflow '+width);
 }
 console.log('PASS browser · simulated coordinates, proposal preview, accept, jump to peak, loop controls');
 await ui.setViewportSize({width:390,height:844});
 await ui.evaluate(()=>{
  for(let i=0;i<5;i++)(s.data.points[25+i]??={})[0]={x:230+i*40,y:130+10*i};
  s.data.ref=[{x:0,y:200},{x:0,y:120},{x:100,y:200}];refresh();
 });
 // Only a model stub and generated coordinate data, no video source.
 await ui.route('https://cdn.jsdelivr.net/**/vision_bundle.mjs',route=>route.fulfill({
  contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},
  body:`export const FilesetResolver={forVisionTasks:async()=>({})};
  export const HandLandmarker={createFromOptions:async()=>({detect:()=>({
   landmarks:[Array.from({length:21},()=>({x:.5,y:.5}))]
  })})};`
 }));
 await ui.evaluate(()=>{
  window.originalMove=moveTo;moveTo=async(a,f)=>{a.f=f};
  window.originalDraw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=()=>{};
  seek(23);
 });
 await ui.locator('#scanHand').click();
 await ui.waitForFunction(()=>!busy);
 assert.equal(await ui.evaluate(()=>s.data.hands[25].length),21);
 assert.equal(await ui.evaluate(()=>s.f),23);
 await ui.evaluate(()=>{
  for(let f=23;f<=25;f++)P(s,f)[0]={x:220,y:125+(f-25)*6};
  for(let f=26;f<=29;f++)P(s,f)[0]={x:220+(f-25)*40,y:125+(f-25)*10};
  refresh();
 });
 await ui.locator('#showHit').click();
 assert.equal(await ui.evaluate(()=>s.f),25);
 assert((await ui.locator('#hitReadout').innerText()).includes('손 관절'));
 await ui.locator('#applyHit').click();
 await ui.locator('#scanSpin').click();await ui.waitForFunction(()=>!busy);
 assert((await ui.locator('#scanState').innerText()).includes('추정 보류'));
 await ui.evaluate(()=>{
  CanvasRenderingContext2D.prototype.drawImage=window.originalDraw;
  moveTo=window.originalMove;
  delete P(s,23)[0];delete P(s,24)[0];
 });
 console.log('PASS browser · mock hand detector, 21-point overlay, contact preview, acceptance and low-contrast spin rejection');
 await ui.locator('#plane').check();
 assert((await ui.locator('#strikeCards').innerText()).includes('km/h'));
 assert(await ui.locator('#armPlot').isVisible());
 await ui.locator('#armPlot').click();
 await ui.locator('#setContact').click();
 await ui.locator('#screen').click({position:{x:150,y:50}});
 assert((await ui.locator('#contactNote').innerText()).includes('직접 표시'));
 await ui.locator('#shoot').click();await ui.locator('#cameraGuide [data-close]').click();
 await ui.locator('#report').click();
 assert((await ui.locator('#summaryView').innerText()).includes('공 속도'));
 await ui.locator('#addLog').click();
 await ui.locator('#summarySheet [data-close]').click();
 await ui.locator('#diary').click();assert.equal(await ui.locator('.logEntry').count(),1);
 await ui.locator('#trendField').selectOption('velocity');
 assert((await ui.locator('#trendSummary').innerText()).includes('km/h'));
 if(process.env.VOLLEY_SHOTS)await ui.screenshot({path:path.join(process.env.VOLLEY_SHOTS,'trend.png')});
 await ui.locator('#historySheet [data-close]').click();
 await ui.locator('#profile').selectOption('2');
 await ui.locator('#diary').click();assert.equal(await ui.locator('.logEntry').count(),0);
 await ui.locator('#historySheet [data-close]').click();
 await ui.locator('#profile').selectOption('1');
 await ui.locator('#attackB').click();
 await ui.evaluate(()=>{
  const a=clips[2];
  Object.defineProperties(s.v,{videoWidth:{value:600},videoHeight:{value:560},duration:{value:2}});
  s.n=a.n;s.data=structuredClone(a.data);s.data.marks=[2,5,10,15,20,33];delete s.data.contact;refresh();
 });
 await ui.locator('#duel').click();
 await ui.locator('[data-sync="500"]').click();
 assert.deepEqual(await ui.evaluate(()=>pair().map(a=>a.f)),[25,20]);
 await ui.locator('#report').click();
 const dl=ui.waitForEvent('download',{timeout:5000});
 await ui.locator('#exportPdf').click();
 const pdf=await dl,bytes=fs.readFileSync(await pdf.path());
 assert(bytes.subarray(0,8).toString()==='%PDF-1.4'&&bytes.length>20000);
 assert(bytes.toString('latin1').match(/\/Type \/Page /g).length>=2);
 if(process.env.VOLLEY_SHOTS)await pdf.saveAs(path.join(process.env.VOLLEY_SHOTS,'volley-test.pdf'));
 await ui.locator('#addLog').click();await ui.locator('#summarySheet [data-close]').click();
 await ui.locator('#diary').click();assert.equal(await ui.locator('.logEntry').count(),3);
 ui.once('dialog',d=>d.accept());await ui.locator('.logEntry button').first().click();
 assert.equal(await ui.locator('.logEntry').count(),2);
 ui.once('dialog',d=>d.accept());await ui.locator('#clearHistory').click();
 assert.equal(await ui.locator('.logEntry').count(),0);
 await ui.locator('#historySheet [data-close]').click();
 console.log('PASS browser · plane gate, manual contact, guide, sync, coaching report, PDF export and history add/filter/delete');
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
 console.log('PASS browser · four tabs, five viewport widths, no unhandled errors or live service calls');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
