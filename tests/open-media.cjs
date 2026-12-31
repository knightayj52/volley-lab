// Exercise the real picker and native video decoder. No private media or login.
const {webkit,chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const base='http://localhost:8017/volley-lab/';
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'open-volley-'));
const fixture=path.join(tmp,'clip.mov');
async function suite(engine){
 const b=await engine.launch(engine===webkit?{executablePath:engine.executablePath()}:{executablePath:process.env.CHROME_BIN,args:['--disable-gpu']});
 try{
  const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:440,height:956}});
  p.setDefaultTimeout(9500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.route('**/*',route=>{
   const u=route.request().url();
   if(u.startsWith('blob:'))return route.continue();
   if(u===base+'config.js')return route.fulfill({contentType:'text/javascript',body:'window.VOLLEY_GOOGLE={}'});
   const file=u.slice(base.length)||'index.html';
   if(u.startsWith(base)&&/^[\w.-]+$/.test(file))return route.fulfill({path:path.resolve(__dirname,'..',file)});
   return route.abort();
  });
  await p.goto(base);
  const choose=async file=>{
   const [c]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#sources label').tap()]);
   await c.setFiles(file);
  };
  await choose({name:'empty.mov',mimeType:'video/quicktime',buffer:Buffer.alloc(0)});
  await p.waitForFunction(()=>!busy&&$('mediaNote').textContent.includes('빈 파일'));
  await p.click('#expertMode');
  // Simulate a browser with decoded pixels but no loadeddata notification.
  await p.evaluate(()=>{
   document.addEventListener('loadeddata',e=>e.stopImmediatePropagation(),true);
   window.initial=s;
  });
  await choose(fixture);
  await p.waitForFunction(()=>!busy&&s!==window.initial&&s.v.readyState>=2&&s.n>15);
  assert(await p.evaluate(()=>$('mediaStatus').hidden&&s.v.videoWidth===320));
  await p.evaluate(()=>{window.old=s});
  await choose({name:'broken.mov',mimeType:'video/quicktime',buffer:Buffer.from('broken media')});
  await p.waitForFunction(()=>!busy&&$('mediaStatus').classList.contains('failed'));
  assert(await p.evaluate(()=>s===window.old&&s.v.isConnected&&s.v.readyState>=2));
  await p.evaluate(()=>{
   window.realTimings=timings;timings=()=>new Promise(()=>{});
  });
  await choose(fixture);
  await p.waitForFunction(()=>busy&&$('mediaNote').textContent.includes('프레임'));
  await p.click('#cancelOpen');await p.waitForFunction(()=>!busy);
  assert(await p.evaluate(()=>s===window.old&&$('mediaStatus').hidden&&document.querySelectorAll('video.decodeSource').length===1));
  await p.evaluate(()=>{timings=window.realTimings});
  await choose(fixture);
  await p.waitForFunction(()=>!busy&&s!==window.old&&s.v.readyState>=2);
  assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'picker, empty, missing loadeddata, bad clip recovery, cancellation, same-file retry');
 }finally{await b.close()}
}
(async()=>{
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=320x240:rate=24:duration=1','-c:v','libx264','-pix_fmt','yuv420p',fixture]);
 for(const engine of [webkit,chromium])await suite(engine);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
