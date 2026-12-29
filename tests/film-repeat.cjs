// Run from the repository root. Requires ffmpeg, Playwright and H.264 support.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const target='http://localhost:8127/volley-lab/';
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'film-repeat-'));
function ffmpeg(args,input){
 const r=spawnSync('ffmpeg',['-v','error','-xerror',...args],{input});
 assert.equal(r.status,0,r.stderr.toString());return r.stdout;
}
async function suite(engine){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROME_BIN,args:['--disable-gpu']}:{});
 try{
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:760}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const url=r.request().url(),name=new URL(url).pathname.split('/').pop();
   if(url.startsWith('blob:'))return r.continue();
   if(name==='config.js')return r.fulfill({body:'',contentType:'text/javascript'});
   if(url.startsWith(target)&&/^[\w.-]*$/.test(name)&&!name.startsWith('.'))return r.fulfill({path:path.join(process.cwd(),name||'index.html')});
   return r.abort();
  });
  await p.goto(target);await p.click('#expertMode');
  await p.setInputFiles('#file',path.join(tmp,'rgb.mp4'));await p.waitForFunction(()=>s.n===24&&!busy);
  await p.evaluate(async()=>{
   stop();await moveTo(s,23);
   for(let f=0;f<24;f++)s.data.points[f]={0:{x:140+4*f,y:80}};
   refresh();
   const frozen=document.createElement('canvas');frozen.width=320;frozen.height=180;
   frozen.getContext('2d').drawImage(s.v,0,0);
   const draw=CanvasRenderingContext2D.prototype.drawImage;
   CanvasRenderingContext2D.prototype.drawImage=function(i,...args){
    if(i===s.v||window.freeze&&i instanceof HTMLVideoElement&&i.classList.contains('filmSource'))i=frozen;
    return draw.call(this,i,...args);
   };
  });
  for(const mode of ['first','repeat','native','frozen']){
   if(mode==='native')await p.evaluate(()=>Object.defineProperty(window,'VideoDecoder',{value:undefined}));
   if(mode==='frozen')await p.evaluate(()=>window.freeze=true);
   await p.evaluate(()=>$('makeFilm').click());
   await p.waitForFunction(()=>!busy,null,{timeout:90000});
   const state=await p.innerText('#filmState');
   assert(await p.evaluate(()=>s.f===23&&!document.querySelector('.filmSource')));
   if(mode==='frozen'){
    assert.match(state,/시점이 맞지 않아/);assert(await p.isHidden('#saveFilm'));
   }else{
    assert(await p.isVisible('#saveFilm'),state);
    const [d]=await Promise.all([p.waitForEvent('download'),p.click('#saveFilm')]);
    // Read the encoded background far from annotations, including the slow replay.
    const strip=ffmpeg(['-i',await d.path(),'-vf','crop=672:38:24:242,scale=320:1','-fps_mode','passthrough','-pix_fmt','gray','-f','rawvideo','-']);
    assert(strip.length>=48*320);
    for(let i=0;i<48;i++){
     const x=22+11*(i%24),row=strip.subarray(i*320,(i+1)*320);
     const lit=Array.from(row.keys()).filter(k=>row[k]>130);
     assert(lit.length>=9&&lit.length<=15&&Math.abs(lit[0]-x)<=2,mode+' frame '+i+' expected stripe at '+x+' saw '+lit[0]);
    }
   }
   await p.click('#closeFilm');await p.waitForFunction(()=>!$('filmDialog').open);
   console.log('PASS',engine.name(),mode);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
(async()=>{
 const raw=Buffer.alloc(320*180*3*24,32);
 for(let i=0;i<24;i++)for(let y=0;y<180;y++){
  const start=((180*i+y)*320+22+11*i)*3;
  raw.fill(235,start,start+12*3);
 }
 ffmpeg(['-f','rawvideo','-s','320x180','-pix_fmt','rgb24','-r','30','-i','-','-pix_fmt','yuv420p','-c:v','libx264',path.join(tmp,'rgb.mp4')],raw);
 for(const engine of [chromium,webkit])await suite(engine);
})().finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
