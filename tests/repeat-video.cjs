// Optional private regression. Arguments are a video path, on-screen player
// number and expected event times in seconds. No source file or result is saved.
// MODEL_DIR should contain vision_bundle.mjs, pose_landmarker_(lite|full).task and wasm/.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [clip,number,take,hit,land]=process.argv.slice(2);
if(!clip||!number||!land||!process.env.MODEL_DIR)throw Error('MODEL_DIR required. Run with video playerNumber take hit land');
// NO_BALL=1 forces the raw detector output and the patch-based path to be empty.
const poseOnly=process.env.NO_BALL==='1';
const base='http://localhost:8127/volley-lab/';
async function analyze(browser){
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
 try{
  page.setDefaultTimeout(600000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const url=route.request().url(),name=new URL(url).pathname.split('/').pop();
   if(url.startsWith('blob:'))return route.continue();
   if(url===base+'config.js')return route.fulfill({body:'window.VOLLEY_GOOGLE={}',contentType:'text/javascript'});
   if(url.startsWith(base)&&/^[\w.-]*$/.test(name)&&!name.startsWith('.'))
    return route.fulfill({path:path.resolve(__dirname,'..',name||'index.html')});
   if(/^(vision_[\w.]+|pose_landmarker_(lite|full).task)$/.test(name)){
    const file=path.join(process.env.MODEL_DIR,/wasm/.test(name)?'wasm':'',name);
    if(fs.existsSync(file))return route.fulfill({path:file,headers:{'access-control-allow-origin':'*'},contentType:name.endsWith('wasm')?'application/wasm':name.endsWith('task')?'application/octet-stream':'text/javascript'});
   }
   return route.abort();
  });
  if(poseOnly)await page.route(base+'auto.js',route=>{
   const code=fs.readFileSync('auto.js','utf8'),anchor='const meta=(toss?';
   assert(code.includes(anchor));
   return route.fulfill({contentType:'text/javascript',body:code.replace(anchor,'balls.forEach((_,i)=>balls[i]=[]);balls.patches=undefined;'+anchor)});
  });
  await page.goto(base);
  await page.setInputFiles('#file',clip);
  await page.waitForFunction(()=>document.querySelector('#playerChoices button')||s.issue||s.data.auto);
  const choices=page.locator('#playerChoices button');
  if(await choices.count())await choices.nth(+number-1).click();
  await page.waitForFunction(()=>!busy);
  assert.deepEqual(errors,[]);
  return await page.evaluate(()=>{
   const r=attackReview(s);if(!r)throw Error(s.issue||'No attack');
   const active=Object.entries(s.data.points).filter(([,p])=>p[0]).map(([f])=>+f);
   return {proof:s.data.auto?.proof,fps:s.data.fps,events:[2,4,5].map(i=>r.frames[i]==null?null:sec(s,r.frames[i])),frames:r.frames,
    six:r.cues?.length===6&&r.rows.every(row=>row.detail&&row.tip),hasHit:r.hasHit,
    ballFrames:active.length,firstBall:active.length?sec(s,active[0]):null,lastBall:active.length?sec(s,active.at(-1)):null,
    estimated:!!P(s,s.n-1)[1]?.h,endRegion:!!s.data.zones?.[s.n-1],endPose:!!P(s,s.n-1)[1]};
  });
 }finally{await page.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--disable-gpu']});
 try{
  let first;
  for(let i=0;i<3;i++){
   const r=await analyze(b);console.log(r);
   assert(r.six);
   if(poseOnly){
    assert.equal(r.ballFrames,0);assert.equal(r.hasHit,false);assert.equal(r.events[1],null);
   }else assert(r.ballFrames>=8&&r.firstBall<hit&&r.lastBall>hit);
   if(!poseOnly)assert(r.endRegion||r.endPose);
   if(process.env.NO_BALL_BEFORE)assert(r.firstBall>=+process.env.NO_BALL_BEFORE);
   if(process.env.EXPECT_REGION)assert(r.endRegion&&r.endPose&&r.estimated);
   r.events.forEach((v,j)=>{if(!poseOnly||j!==1)assert(v!=null&&Math.abs(v-[take,hit,land][j])<.11)});
   if(first&&process.env.STRICT_EVENTS)assert.deepEqual(r.proof,first.proof);
   if(first)assert.equal(r.ballFrames,first.ballFrames);
   if(first&&process.env.STRICT_EVENTS)assert.deepEqual(r.events,first.events);
   if(first)r.frames.forEach((f,j)=>assert(f==null?first.frames[j]==null:first.frames[j]!=null&&Math.abs(f-first.frames[j])<=2));
   first??=r;
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
