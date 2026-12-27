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
 const ui=await context.newPage();ui.on('pageerror',e=>errors.push(e.message));await ui.goto(url);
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
 for(const width of [320,375,390,768,1280]){
  await ui.setViewportSize({width,height:812});
  assert(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'analysis overflow '+width);
 }
 console.log('PASS browser · simulated coordinates, proposal preview, accept, jump to peak, loop controls');
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
 console.log('PASS browser · four tabs, five viewport widths, no unhandled errors or live service calls');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
