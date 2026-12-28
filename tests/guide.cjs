// Local files only. Emulation checks layout and playback, not the OS install flow.
const pw=require('playwright'), fs=require('node:fs'), path=require('node:path');
const assert=require('node:assert/strict');
const server=require('node:http').createServer((req,res)=>{
 const name=req.url.split('?')[0].slice(1)||'index.html';
 if(!/^[\w.-]+$/.test(name)||name.startsWith('.'))return res.writeHead(404).end();
 const file=path.join(__dirname,'..',name);
 if(!fs.existsSync(file))return res.writeHead(404).end();
 const data=name==='config.js'?Buffer.from('window.VOLLEY_GOOGLE={};'):fs.readFileSync(file);
 const mime={js:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',mp4:'video/mp4',webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml'};
 res.setHeader('Content-Type',mime[name.split('.').pop()]||'application/octet-stream');
 res.setHeader('Accept-Ranges','bytes');
 const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'');
 if(!range)return res.end(data);
 const start=+range[1],end=Math.min(+range[2]||data.length-1,data.length-1);
 res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':end-start+1});
 res.end(data.subarray(start,end+1));
});
async function test(engine){
 const b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROME_BIN,args:['--disable-gpu']}: {});
 try{
 const url='http://127.0.0.1:'+server.address().port+'/';
 const p=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 p.setDefaultTimeout(6500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 await p.goto(url);
 await p.tap('#guide');
 const state=()=>p.evaluate(()=>{const v=document.querySelector('#walkthrough');return [v.currentTime,v.duration,v.error?.message,document.querySelector('#videoNotice').textContent]});
 try{await p.waitForFunction(()=>document.querySelector('#walkthrough').currentTime>0.1)}catch(e){console.log(await state(),errors);throw e}
 assert.equal((await state())[1],70);
 for (const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[844,390],[1280,860]]){
  await p.setViewportSize({width,height});
  await p.waitForTimeout(120);
  assert(await p.isVisible("#walkthrough"));
  const dims=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,#tutorial,#chapters')].map(e=>e.scrollWidth-e.clientWidth));
  assert(dims.every(d=>d<=1),engine+' '+width+' overflow '+dims);
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/'+engine+width+'.png'});
 }
 await p.setViewportSize({width:375,height:667});
 for(const sec of [60,40,20,30,50,10,0]){
  await p.tap('[data-at="'+sec+'"]');
  await p.waitForFunction(t=>{const v=document.querySelector('#walkthrough');return !v.seeking&&!v.paused&&v.currentTime>t+.03&&v.currentTime<t+3&&+document.querySelector('#chapters [aria-current=step]').dataset.at===t},sec);
 }
 await p.evaluate(()=>document.querySelector('#walkthrough').currentTime=69.8);
 await p.waitForFunction(()=>document.querySelector('#walkthrough').ended);
 await p.tap('#replayGuide');
 await p.waitForFunction(()=>document.querySelector('#walkthrough').currentTime<1);
 await p.tap('#installFromGuide');
 assert(await p.isVisible('#installSheet'));
 await p.tap('#installSheet [data-close]');
 await p.tap('#readGuide');
 assert(await p.isVisible('#info'));
 assert(await p.evaluate(()=>document.querySelector('#walkthrough').paused));
 await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
 await p.reload();
 assert(await p.isHidden('#installHelp'));
 await p.tap('#guide');
 await p.evaluate(()=>{const v=document.querySelector('#walkthrough');v.src='/missing.mp4';v.load()});
 await p.waitForSelector('#videoNotice');
 await p.tap('#readGuide');
 assert(await p.isVisible('#info'));
 if(engine==='chromium'){
  const cached=await p.evaluate(async()=>{
   await navigator.serviceWorker.register('./sw.js');
   await navigator.serviceWorker.ready;
   return (await (await caches.open((await caches.keys())[0])).keys()).map(r=>new URL(r.url).pathname);
  });
  assert(cached.includes('/guide.js')&&cached.includes('/maskable.png'));
  assert(!cached.includes('/guide.mp4')&&!cached.includes('/config.js'));
 }
 assert.deepEqual(errors,[]);
 console.log('PASS',engine,'7 viewports, playback, chapters, replay, install help, text, simulated standalone');
 }finally{await b.close()}
}
server.listen(0,'127.0.0.1',async()=>{
 try{for(const engine of ['chromium','webkit'])try{await test(engine)}catch(e){console.error(engine,e);process.exitCode=1}}finally{server.close()}
});
