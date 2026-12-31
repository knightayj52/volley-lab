// Reproducible H.264 fixture with a moving ball. Body landmarks are synthetic.
// Optional MODEL_DIR runs the production MediaPipe bundle on the empty scene.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const target='http://localhost:8127/volley-lab/';
function clip(ball){
 const raw=Buffer.alloc(320*240*3*40,30);
 if(ball)for(let f=0;f<40;f++){
  const x=70+5*f,y=Math.round(22+(f-15)**2*.28);
  for(let u=-6;u<=6;u++)for(let v=-6;v<=6;v++)if(u*u+v*v<=36){
   const j=((240*f+y+v)*320+x+u)*3;raw[j]=255;raw[j+1]=213;
  }
 }
 const tmp=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"volley-")),out=path.join(tmp,"test.mp4");
 const r=spawnSync('ffmpeg',['-loglevel','error','-f','rawvideo','-s','320x240','-pix_fmt','rgb24','-r','30','-i','-','-pix_fmt','yuv420p','-c:v','libx264','-f','mp4','-movflags','+faststart',out],{input:raw});
 assert.equal(r.status,0,r.stderr.toString());const buffer=fs.readFileSync(out);fs.rmSync(tmp,{recursive:true});return {name:'motion.mp4',mimeType:'video/mp4',buffer};
}
const moving=clip(true),empty=clip(false);
function simulate(type){
 poseEngine={detect(){
  const f=s.f,h=f>=11&&f<31?Math.round(41*Math.sin((f-10)*Math.PI/22)):0;
  function player(x,jump){
   const y=144-jump;
   const lm=Array(33);
   for(const [i,u,v] of [[0,x,y-69],[11,x-13,y-49],[12,x+13,y-49],[23,x-9,y],[24,x+9,y],
     [25,x-10,y+38],[26,x+10,y+38],[27,x-11,y+74],[28,x+11,y+74],
     [13,x-20,y-20],[14,x+31,y-52],[15,x-25,y-17],[16,x+15,jump?Math.min(225,33+(f-21)**2):y-10]]){
     lm[i]={x:u/320,y:v/240,visibility:1};
   }
   return lm;
  }
  if(type==='none')return {landmarks:[]};
  if(type==='error')throw Error('synthetic');
  const list=[player(160,h)];
  if(type==='two'){
   const setter=player(80,0);
   if(f===4)for(const k of [15,16])setter[k]={x:(k===15?86:94)/320,y:59/240,visibility:1};
   list.unshift(setter);
  }
  if(type==='left')[15,13].forEach(k=>{const p=list[0];[p[k],p[k+1]]=[p[k+1],p[k]]});
  return {landmarks:list};
 }};
}
async function suite(engine){
 const b=await engine.launch(engine===chromium?{executablePath:process.env.CHROME_BIN,args:['--disable-gpu']}: {});
 try{
 const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:760}});
 p.setDefaultTimeout(18000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.route('**/*',r=>{
  const url=r.request().url(),name=new URL(url).pathname.split('/').pop();
  if(url.startsWith('blob:'))return r.continue();
  if(url===target+'config.js')return r.fulfill({body:'window.VOLLEY_GOOGLE={}',contentType:'text/javascript'});
  if(url.startsWith(target)&&/^[\w.-]*$/.test(name)&&!name.startsWith('.'))return r.fulfill({path:path.join(__dirname,'..',name||'index.html')});
  if(process.env.MODEL_DIR&&/^(vision_.*|pose_landmarker_lite.task)$/.test(name)){
   const file=path.join(process.env.MODEL_DIR,/wasm/.test(name)?'wasm':'',name);
   if(fs.existsSync(file))return r.fulfill({path:file,headers:{'access-control-allow-origin':'*'},contentType:name.endsWith('wasm')?'application/wasm':name.endsWith('task')?'application/octet-stream':'text/javascript'});
  }
  return r.abort();
 });
 await p.goto(target);
 await p.evaluate(()=>document.addEventListener('error',e=>{if(e.target.tagName==='VIDEO')window.lastError=e.target.error?.message},true));
 const upload=async (type,file=moving)=>{
  if(type)await p.evaluate(simulate,type);
  await p.evaluate(()=>{window.oldClip=s});await p.setInputFiles('#file',file);await p.waitForFunction(()=>s!==window.oldClip||!busy&&$('msg').textContent.includes('재생할 수'),null,{timeout:25000});assert(await p.evaluate(()=>s!==window.oldClip),'video open failed '+await p.evaluate(()=>window.lastError));
  await p.waitForFunction(()=>s.data.auto||s.issue||document.querySelector('#playerChoices button'),null,{timeout:60000});
 };
 const done=()=>p.waitForFunction(()=>!busy&&!document.querySelector('#autoDialog').open);
 const snap=()=>p.evaluate(()=>({meta:s.data.auto,hand:s.data.hand,marks:M(s),issue:s.issue,release:s.data.release,apex:s.data.apex,n:s.n}));
 const regression=await p.evaluate(()=>{
  const a={n:46,data:{fps:30},v:{videoWidth:320,videoHeight:240}};
  const players=new Map(),balls=[];
  for(let f=0;f<a.n;f++){
   const y=125-45*Math.max(0,1-(f-25)**2/81);
   players.set(f,{points:{1:{x:160,y}},radius:25});
   const b=f<=25?{x:110+f*2,y:25+.35*(f-15)**2}:{x:160-23*(f-25),y:60+5*(f-25)};
   balls.push(f<=29?[{...b,r:5,score:.95}]:[]);
  }
  const arc=AutoMotion.arc(a,balls,players),proxy=AutoMotion.overhead(a,players,arc);
  const anchor={x:10,y:10,radius:20,shirt:[25,30,40]};
  const gap=Array.from({length:8},()=>[]);
  const resume=p=>AutoMotion.follow([[anchor],...gap,[p]],0,anchor).has(9);
  return [proxy?.hit,proxy?.take<25&&proxy?.land>25,resume(anchor),resume({...anchor,shirt:[255,230,10]}),resume({...anchor,x:240})];
 });
 assert.deepEqual(regression,[25,true,true,false,false]);
 assert(await p.evaluate(()=>{
  const rgb=new Uint8ClampedArray(160*120*4),scan=()=>TossScan.antenna([rgb,rgb,rgb],160,120,1);
  if(scan())return false;
  for(let y=10;y<50;y++)rgb.set(Math.floor(y/5)%2?[240,240,240]:[220,30,30],(y*160+30)*4);
  if(scan())return false;
  for(let x=31;x<=90;x++)rgb.set([240,240,240],(50*160+x)*4);
  const ref=scan();
  return ref?.[0].x===30&&ref[0].y===50&&ref[1].y===10&&ref[2].x===80;
 }));

 assert(await p.isHidden('#tabs'));
 assert(await p.evaluate(()=>$('empty').clientWidth<innerWidth));
 if(process.env.SHOTS)await p.screenshot({path:'/tmp/open.png'});
 if(process.env.MODEL_DIR&&engine===chromium){
  await upload(null,empty);await done();
  assert.match((await snap()).issue,/선수를 찾지/,JSON.stringify(await snap()));
  console.log('PASS production pose model initialized, no person on blank clip');
  if(process.env.ONE_CLIP&&process.env.TWO_CLIP){
   await upload(null,process.env.ONE_CLIP);await done();
   assert((await snap()).meta?.frames>=3,JSON.stringify(await snap()));
   console.log('PASS real model, one person');
   await upload(null,process.env.TWO_CLIP);
   assert.equal(await p.locator('#playerChoices button').count(),2);
   await p.locator('#playerChoices button').first().click();await done();
   assert((await snap()).meta?.frames>=3,JSON.stringify(await snap()));
   console.log('PASS real model, two people');
  }
 }
 // Positive and negative controls for each comparison. No footage in the repository.
 const checks=await p.evaluate(()=>{
  const a={i:2,n:60,v:{videoWidth:400,videoHeight:300},data:{fps:30,hand:7,auto:{near:true},release:2,apex:20,points:{},marks:[3,17,21,26,34,41]}};
  for(let f=0;f<a.n;f++){
   const x=f<10?100+6*f:f<21?160+2*(f-10):182+5*(f-21);
   const y=140-Math.max(0,36-4*Math.abs(30-f));
   a.data.points[f]={3:{x,y:y-40},5:{x:x+20,y:y-30},7:{x:x+20,y:y-60},
    8:{x:x-8,y},9:{x:x+8,y},12:{x:x-40,y:y+80},13:{x:x+4,y:y+80}};
  }
  const result=personalReview(a,a.data.marks,30);
  const b=personalReview(a,[3,17,21,26,27,41],30);
  return [result.map(q=>q.status),b[1].status,b[4].status];
 });
 assert.deepEqual(checks,[['감속 확인','빠른 진입 가능성','가로 이동 우세','팔꿈치가 낮게 보임','정점 이후','한쪽 치우침 확인'],'늦은 진입 가능성','정점 이전']);
 assert(await p.evaluate(()=>{
  const z={take:14,peak:20,hit:21,land:28};
  const floor={};
  for(let i=5;i<=35;i++)floor[i]={x:80,y:100-Math.max(0,Math.min(20,(i-12)*6,(27-i)*6))};
  const pair=Continuity.contactWindow(floor,z,20,30);
  if(pair?.take!==13||pair.land!==27)return false;
  const blank=Object.fromEntries(Object.keys(floor).map(f=>[f,{x:80,y:100}]));
  if(Continuity.contactWindow(blank,z,20,30))return false;
  for(let f=9;f<17;f++)delete floor[f];
  if(Continuity.contactWindow(floor,z,20,30))return false;
  const a={n:40,data:{fps:30,hand:6,points:{21:{0:{x:40,y:8},2:{x:36,y:46},4:{x:38,y:31,h:true,fit:true},6:{x:40,y:16,h:true,fit:true,bounds:[156,169]}}}}};
  const frames=[0,null,14,17,21,28];
  if(jointReview(a,frames).elbow)return false;
  a.data.points[20]={6:{x:49,y:20,h:true,filled:true}};
  const out=jointReview(a,frames);
  return out.fit&&out.elbow==='155–170°';
 }));
 // The visible player's seek fails midway. An independent reader must finish the scan.
 await p.evaluate(()=>{
  window.seekCount=0;window.realMove=moveTo;
  moveTo=async (a,f)=>{
   if(a===s&&f===13&&!window.seekCount){window.seekCount++;throw Error('seek')}
   return window.realMove(a,f);
  };
 });
 // Break only the first object URL, never the underlying local file.
 await p.evaluate(()=>{
  const original=URL.createObjectURL;
  URL.createObjectURL=function(source){
   if(!(source instanceof File))return original.call(URL,source);
   URL.createObjectURL=original;
   return original.call(URL,new Blob(['unreadable'],{type:'video/mp4'}));
  };
 });
 await upload('one');await done();
 assert(await p.evaluate(()=>{
  moveTo=window.realMove;
  return window.seekCount===1&&!s.issue&&s.data.auto&&!document.querySelector('.filmSource');
 }),'failed seek recovery');
 assert(await p.evaluate(()=>s.v.src.startsWith('data:video/mp4')&&s.file instanceof File),'retry without reselection');
 console.log('PASS',engine.name(),'retry without reselection');
 let result=await snap();console.log(engine.name(),result);
 assert(result.meta?.near&&result.meta.balls>=30&&result.marks[4]>=19&&result.marks[4]<=23&&result.apex!=null);
 assert(await p.isVisible('#autoReport'));
 assert(await p.isVisible('#analysisChart'));
 assert(await p.isVisible('#takeaway .primary'));
 assert(await p.isVisible('#takeaway h2'));
 assert(!/px|ms\b/.test(await p.innerText('#takeaway')));
 await p.click('#takeaway .primary');
 await p.waitForFunction(()=>playing);
 await p.waitForFunction(()=>!playing);
 assert(await p.evaluate(()=>{
  const p={1:{x:10,y:10},2:{x:15,y:20},4:{x:16,y:30,h:true},6:{x:17,y:31,h:true}};
  const clip={n:3,data:{points:{1:p},fps:30,track:{1:{x:15,y:40}}}};
  Continuity.guard(clip,{proxy:{take:0,land:2}},10);
  return !!p[2]&&!p[4]&&!p[6];
 }));
 assert(await p.isVisible('#makeFilm'));
 await p.keyboard.press('3');assert.equal(await p.evaluate(()=>s.f),result.marks[2]);
 await p.click('#makeFilm');await p.click('#closeFilm');await done();
 assert.equal(await p.evaluate(()=>s.f),result.marks[2]);
 assert.equal(await p.locator('.phaseCoach').count(),6);
 assert.equal(await p.locator('#jumpStrip button').count(),6);
 await p.locator('#jumpStrip button').nth(4).click();
 assert.equal(await p.evaluate(()=>s.f),result.marks[4]);
 assert(await p.evaluate(()=>!document.querySelector('.evidence').open));
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.locator('.phaseCoach button').nth(4).click();
 assert.equal(await p.evaluate(()=>s.f),result.marks[4]);
 assert.match(await p.innerText('#liveCoach'),/타격/);
 await p.click('#autoBody button.primary');
 await p.waitForFunction(()=>playing&&s.f>0);
 assert.equal(await p.evaluate(()=>s.v.playbackRate),.25);
 await p.evaluate(()=>stop());
 await p.locator('.phaseCoach button').nth(4).click();
 assert(await p.evaluate(()=>{
  const review=attackReview(s),report=singleReport(s);
  if(!review.rows.every(q=>report.tips.some(x=>x.includes(q.name+' '+q.label))))return false;
  const a={...s,data:{...s.data,marks:[],auto:{proxy:{take:11,land:31,peak:21,hit:22}},points:{}}};
  const partial=attackReview(a);
  return partial.rows[0].f==null&&partial.rows[3].basis.includes('미확인')&&partial.rows[4].f===22&&
   partial.intervals.length===3&&singleReport(a).values.airtime==null&&a.data.marks.length===0;
 }));

 await p.click('#next');
 await p.waitForFunction(()=>!s.v.seeking);
 assert(await p.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
  const ctx=canvas.getContext('2d');ctx.drawImage(s.v,0,0);
  return ctx.getImageData(0,0,320,240).data.some((n,i)=>i%4===0&&n>180);
 }), 'decoded frames after analysis');
 for(const width of [320,375,390,430,768,1280]){
  await p.setViewportSize({width,height:780});
  assert(await p.isVisible('.ver'));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
 }
 if(process.env.SHOTS)await p.screenshot({path:'/tmp/result.png'});
 await p.click('#autoReport');await p.keyboard.press('Escape');
 await p.click('#expertMode');assert(await p.isVisible('#pickPlayer'));
 await p.evaluate(()=>{const record=JSON.parse(JSON.stringify(snapshot()));restoreRecord(record)});
 await p.click('#simpleMode');assert.deepEqual(await snap(),result);
 await p.evaluate(()=>{window.oldAnalysis=s.data;window.savedVideo=s.v;seek(s.n-3);$('rate').value='1';play()});
 await p.waitForFunction(()=>s.v.ended&&!playing);
 await p.click('#autoRetry');
 await p.waitForFunction(()=>!busy&&s.data!==oldAnalysis&&!s.v.seeking);
 assert.deepEqual(await snap(),result);
 assert(await p.evaluate(()=>savedVideo===s.v&&!s.v.seeking&&frame(s,s.v.currentTime)===M(s)[4]));
 await upload('two');assert.equal(await p.locator('#playerChoices button').count(),2);
 await p.locator('#playerChoices button').nth(1).click();await done();
 assert.deepEqual((await snap()).marks,result.marks);assert.equal((await snap()).release,4);
 await upload('two');await p.click('#abortAuto');await done();assert.match((await snap()).issue,/중단/);
 await upload('left',empty);await done();result=await snap();
 assert.equal(result.hand,6);assert(!result.meta.near&&result.meta.balls===0);assert.match(await p.innerText('#autoCard'),/접촉 미확인/);
 assert(await p.evaluate(()=>{
  const r=attackReview(s);
  return r.rows.length===6&&!r.hasHit&&r.frames[4]===null&&r.intervals.length===1&&r.rows[4].name==='팔 뻗기';
 }));
 await upload('none');await done();assert.match((await snap()).issue,/선수를 찾지/);
 await upload('error');await done();assert.match((await snap()).issue,/분석하지 못/);
 await p.evaluate(simulate,'one');await p.click('#autoRetry');await done();assert((await snap()).meta.near);
 await p.click('#expertMode');await p.setInputFiles('#file',empty);
 await p.waitForFunction(()=>!busy&&s.n&&!s.data.auto);assert(await p.isHidden('#autoDialog'));
 await p.click('#simpleMode');await p.click('#openToss');
 assert.equal(await p.evaluate(()=>idx),0);
 await p.setInputFiles('#file',moving);await p.waitForFunction(()=>!busy&&s.n);
 await p.evaluate(()=>{
  s.data.ref=[{x:220,y:180},{x:220,y:116},{x:140,y:180}];
  s.data.marks=[0,3,6,9,31];s.data.points[6]={0:{x:250,y:165}};
  const o=flight(s);for(let f=6;f<=31;f++)s.data.points[f]={0:o.b.px(o.ideal(f))};refresh();
 });
 assert.equal(await p.evaluate(()=>flight(s).score),'100.0%');
 if(await p.evaluate(()=>!!window.VideoEncoder&&!!window.VideoFrame)){
  await p.click('#makeFilm');await p.waitForFunction(()=>!busy,null,{timeout:90000});
  assert(await p.isVisible('#saveFilm'),await p.innerText('#filmState'));
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#saveFilm')]);
  const path=await download.path();
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,duration','-of','json',path]);
  const video=JSON.parse(probe.stdout).streams[0];
  assert.equal(video.codec_name,'h264');assert.equal(video.width,720);assert.equal(video.height,1200);assert(+video.duration>12);
  assert.equal(spawnSync('ffmpeg',['-v','error','-xerror','-i',path,'-f','null','-']).status,0);
  await p.click('#closeFilm');console.log('PASS',engine.name(),'MP4 download and decode');
 }
 assert(await p.evaluate(()=>{
  const tracks=Array.from({length:13},(_,i)=>[5*i,60-5*i].map(x=>({x,y:20,radius:18,shirt:[22,25,33]})));
  const followed=AutoMotion.follow(tracks,0,tracks[0][0]);
  return !followed.has(6)&&followed.get(12)?.x===60;
 }));
 await p.evaluate(()=>{$('pairLab').open=true});
 await p.click('#beforeClip');await upload('one');await done();
 await p.click('#afterClip');await upload('one');await done();
 await p.evaluate(()=>{s.data.marks=[];s.data.auto.proxy={take:14,hit:22,land:34,peak:21};refresh()});
 await p.click('#pairGo');
 assert(await p.evaluate(()=>idx===5&&ready()&&$('pairDelta').textContent.includes('이후 − 이전')));
 await p.selectOption('#pairType','views');
 await p.click('[data-sync="500"]');
 assert(await p.evaluate(()=>pair().every(a=>a.f===M(a)[4])&&clips[4].data.marks.length===0));
 await p.evaluate(()=>seek(200));
 assert(await p.evaluate(()=>{
  const [x,y]=pair().map(a=>sec(a,a.f)-sec(a,M(a)[4]));
  return Math.abs(x-y)<.035&&document.documentElement.scrollWidth<=innerWidth+1;
 }));
 await p.click('#beforeClip');
 console.log('PASS',engine.name(),'crossing, before/after, two cameras and unmodified marks');
 assert.deepEqual(errors,[]);
 console.log('PASS',engine.name(),'auto, left, right, selection, cancellation, missing, error, retry, restore, expert');
 }finally{await b.close()}
}
(async()=>{for(const engine of [webkit,chromium])await suite(engine)})().catch(e=>{console.error(e);process.exitCode=1});
