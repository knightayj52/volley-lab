'use strict';
let poseEngine,abortPose=false;
const bodyParts=[0,11,12,13,14,15,16,23,24,25,26,27,28];
async function getPoseEngine(){
 if(!poseEngine){
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver,PoseLandmarker}=await import(base+'/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks(base+'/wasm');
  poseEngine=await PoseLandmarker.createFromOptions(vision,{
   baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',delegate:'CPU'},
   runningMode:'IMAGE',numPoses:12,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.45
  })
 }
 return poseEngine
}
function candidates(result,w,h,feet=false){
 return result.landmarks.map((lm,index)=>{
  const points={};
  for(const [n,j] of (feet?[...bodyParts,29,30,31,32]:bodyParts).entries()){
   const p=lm[j];
   if(!p||!(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))continue;
   points[n+1]={x:Math.round(p.x*w*10)/10,y:Math.round(p.y*h*10)/10,a:true,h:(p.visibility??1)<.6};
   const world=result.worldLandmarks?.[index]?.[j];
   if([2,3,8,9].includes(n+1)&&world&&[world.x,world.y,world.z].every(Number.isFinite))
    points[n+1].world=[world.x,world.y,world.z].map(v=>+v.toFixed(5));
  }
  const torso=[2,3,8,9].map(j=>points[j]).filter(Boolean);
  if(torso.length<3||torso.filter(p=>!p.h).length<2)return null;
  const x=torso.reduce((a,p)=>a+p.x,0)/torso.length,y=torso.reduce((a,p)=>a+p.y,0)/torso.length;
  const radius=Math.max(h*.035,...torso.map(p=>Math.hypot(x-p.x,y-p.y)));
  return {points,x,y,radius}
 }).filter(Boolean)
}
function closest(players,target,first){
 let best=null,d=Infinity;
 for(const p of players){
  const dist=Math.hypot(p.x-target.x,p.y-target.y);
  const limit=first?2.4*p.radius:1.5*target.radius+4;
  if(dist>limit||!first&&(p.radius<.5*target.radius||p.radius>1.8*target.radius))continue;
  const score=dist+(first?0:Math.abs(p.radius-target.radius));
  if(score<d){best=p;d=score}
 }
 return best
}
function angle(a,b,c){
 if(!a||!b||!c||a.h||b.h||c.h)return '—';
 const dx=a.x-b.x,dy=a.y-b.y,ex=c.x-b.x,ey=c.y-b.y;
 const len=Math.hypot(dx,dy)*Math.hypot(ex,ey);
 if(!len)return '—';
 return Math.round(Math.acos(clamp((dx*ex+dy*ey)/len,-1,1))*180/Math.PI)+'°'
}
function drawJointMetrics(){
 if(!s.n||cmp())return;
 const p=P(s,s.f),k=s.data.hand;
 $('jointMetrics').textContent='팔꿈치 '+angle(p[k-4],p[k-2],p[k])+'   ·   왼 무릎 '+angle(p[8],p[10],p[12])+'   ·   오른 무릎 '+angle(p[9],p[11],p[13])+'   (2D 추정)';
}
function attackChart(a,frames,review){
 const [stride,plant,take,draw,contact,land]=frames;
 if(take==null||land==null||take>=land)return false;
 const hit=contact??review?.target??a.data.auto?.bodyPeak??frame(a,(sec(a,take)+sec(a,land))/2);
 if(hit==null)return false;
 const lo=Math.max(0,frame(a,sec(a,stride??take)-.12)),hi=Math.min(a.n-1,frame(a,sec(a,land)+.38));
 if(hi-lo>1800)return false;
 const series=[];
 const radius=Math.max(1,Math.min(3,Math.round(a.data.fps*.06)));
 for(let f=lo;f<=hi;f++){
  const h=hip(P(a,f));if(!h)continue;
  const near=[];
  for(let i=Math.max(lo,f-radius);i<=Math.min(hi,f+radius);i++){
   const v=hip(P(a,i));
   if(v&&Math.abs(sec(a,i)-sec(a,f))<=.105&&(i===f||trusted(v)))near.push(v.y);
  }
  near.sort((u,v)=>u-v);
  series.push({f,y:near.length>=3?near[near.length>>1]:h.y,h:!trusted(h)});

 }
 const origin=series.find(q=>q.f===take)??series.find(q=>q.f>take&&sec(a,q.f)-sec(a,take)<.10);
 if(!origin||series.length<5)return false;
 const proxy=review?.floor||a.data.auto?.proxy&&!a.data.auto.proxy.shoe;
 $('graphHead').textContent='고관절 높이 변화';
 $('graphUnit').textContent=(proxy?'상승 시작':'도약')+' 기준 · 상대 높이';
 $('graphNote').textContent='점선은 추정, 빈 구간은 추적 불가 · 그래프를 누르면 해당 시점으로 이동합니다.';
 gc.clearRect(0,0,1000,200);
 const x=f=>72+880*(sec(a,f)-sec(a,lo))/(sec(a,hi)-sec(a,lo));
 const top=Math.max(1,...series.map(q=>origin.y-q.y)),base=Math.min(0,...series.map(q=>origin.y-q.y));
 const y=q=>143-119*(origin.y-q.y-base)/(top-base);
 for(const v of [base,(top+base)/2,top]){
  const yy=y({y:origin.y-v});
  line(gc,{x:72,y:yy},{x:952,y:yy},'#333743',1);text(gc,v===top?'높음':v===base?'낮음':'',5,yy+6,'#a8afc4',20);
 }
 let last;
 for(const q of series){
  const u={x:x(q.f),y:y(q)};
  const dt=last?sec(a,q.f)-sec(a,last.f):Infinity;
  if(last&&dt<=.16&&q.f-last.f<=3&&Math.abs(q.y-last.rawY)<(a.data.auto?.scale||Infinity)*(1+dt*9))
   line(gc,last,u,q.f<=hit?'#76e6d5':'#c2c5dd',4,q.h||last.h||q.f-last.f>1);
  last={...q,...u,rawY:q.y};
 }
 let prev=-100;
 for(const [f,title,col] of [[take,proxy?'상승':'도약',white],[hit,contact!=null?'타격 후보':review?.hitTitle||'공중',pink],[land,proxy?'하강':'착지',white]]){
  const u=x(f),v=series.find(q=>q.f===f);
  line(gc,{x:u,y:12},{x:u,y:156},col,1,true);
  if(v)dot(gc,{x:u,y:y(v)},6,col);
  if(u-prev>67){text(gc,title,u-25,188,col,24);prev=u}
 }
 const cursor=x(a.f);if(cursor>=72&&cursor<=952)line(gc,{x:cursor,y:9},{x:cursor,y:155},'#ffcd66',3);
 chartRange(72,952,sec(a,lo),sec(a,hi),t=>frame(a,t));
 return true;
}
function relativeGraph(){
 if(s.data.auto&&window.quickAnalyze?.simple()){
  const frames=window.quickAnalyze.frames?.(s);
  if(frames&&attackChart(s,frames,window.quickAnalyze?.review?.(s)))return;
 }
 $('graphHead').textContent='고관절 상대 높이';
 $('graphUnit').textContent='영상 시점 (초) · 높이 변화 (px)';
 gc.clearRect(0,0,1000,200);
 const frames=Object.keys(s.data.points).map(Number).filter(f=>hip(P(s,f))).sort((a,b)=>a-b);
 if(frames.length<2){
  text(gc,'선수 분석 또는 양쪽 고관절 표시 후 그래프가 나타납니다.',45,107,'#b9bbc6',25);
  $('graphNote').textContent='도약 시점 또는 처음 표시한 프레임을 기준으로 합니다.';return
 }
 const ref=hip(P(s,M(s)[2]))?M(s)[2]:frames[0],zero=hip(P(s,ref)).y;
 const arr=frames.map(f=>({f,t:sec(s,f),h:hip(P(s,f)).h,v:zero-hip(P(s,f)).y}));
 const head=[];
 if(s.data.auto?.proxy){
  const {take,land}=s.data.auto.proxy;
  const face=P(s,take)[1]||P(s,ref)[1];
  if(face)for(let f=Math.max(take-3,0);f<=Math.min(s.n-1,land+3);f++){
   const p=P(s,f)[1];
   if(trusted(p))head.push({f,t:sec(s,f),v:face.y-p.y});
  }
  if(head.length)$('graphHead').textContent='고관절 · 머리 상대 높이';
 }
 let lo=0,hi=0;for(const q of [...arr,...head]){lo=Math.min(lo,q.v);hi=Math.max(hi,q.v)}
 const start=arr[0].t,T=arr[arr.length-1].t-start||1;
 const X=t=>89+870*(t-start)/T,Y=v=>150-123*(v-lo)/(hi-lo||1);
 for(let i=0;i<=3;i++){
  const value=lo+i*(hi-lo)/3,y=Y(value);
  if(i&&hi===lo)break;
  line(gc,{x:82,y},{x:960,y},'#393a43',1);text(gc,String(Math.round(value)),7,y+5,'#b9bbc6',19)
 }
 for(let i=0;i<=3;i++)text(gc,(start+i*T/3).toFixed(2),57+i*290,192,'#b9bbc6',19);
 let prev;
 for(const q of arr){
  const now={x:X(q.t),y:Y(q.v)};
  if(prev&&prev.f===q.f-1)line(gc,prev,now,blue,4,prev.h||q.h);
  dot(gc,now,3,q.h?yellow:blue);prev={...now,f:q.f,h:q.h}
 }
 for(const [i,q] of head.entries()){
  const u=head[i-1];if(u&&q.f===u.f+1)line(gc,{x:X(u.t),y:Y(u.v)},{x:X(q.t),y:Y(q.v)},yellow,4);
 }
 chartRange(89,959,start,start+T,t=>frame(s,t));
 const x=X(sec(s,s.f));
 if(x>=89&&x<=959)line(gc,{x,y:15},{x,y:160},pink,3);
 $('graphNote').textContent=head.length?'파랑은 고관절, 노랑은 상승 구간의 머리 높이 변화입니다. 각각의 시작 높이를 0으로 둡니다. 빈 구간은 추적하지 못했습니다.':fmt(sec(s,ref))+'의 고관절 중점을 기준으로 한 픽셀 변화입니다. 실제 점프 높이와 다를 수 있습니다.'
}
function refreshAI(){
 $('pickPlayer').classList.toggle('on',aiming);C.classList.toggle('aim',aiming);
 $('pickPlayer').textContent=aiming?'선택 취소':s.anchor?'선수 다시 선택':'선수 선택';
 $('overlays').textContent=showOverlays?'표시 숨기기':'표시 보기';
 $('estimate').disabled=busy||!s.anchor;
 $('promptAI').textContent=aiming?'화면에서 분석할 선수의 가슴 또는 허리 중앙을 누르세요.':s.anchor?
 '선택한 프레임부터 추정합니다. 다른 선수를 따라가면 중단하고 다시 선택하세요.':'시작 시점에서 선수를 골라 관절을 추정하세요. AI 모델을 처음 불러올 때 인터넷이 필요합니다.';
}
function selectPlayer(q){
 s.anchor={...q,f:s.f};aiming=false;showOverlays=true;refresh();
 $('promptAI').textContent=fmt(sec(s,s.f))+'에서 선수를 선택했습니다. 분석할 길이를 고르고 시작하세요.'
}
$('pickPlayer').onclick=()=>{
 if(busy||!s.n||cmp())return;stop();contactTarget=null;aiming=!aiming;$('edit').open=false;refreshAI();draw()
};
$('overlays').onclick=()=>{if(!busy){showOverlays=!showOverlays;refreshAI();draw()}};
$('cancelAI').onclick=()=>{abortPose=true;$('promptAI').textContent='분석을 중단하고 있습니다.'};
function moveTo(a,f,part=.5){
 const v=a.v,{lo,hi}=frameWindow(a,f);
 if(!(hi>lo))return Promise.reject(Error('seek'));
 const ready=()=>!v.seeking&&v.readyState>=2&&v.currentTime>=lo-.0001&&v.currentTime<hi;
 if(ready()){a.f=f;return Promise.resolve()}
 return new Promise((ok,no)=>{
  let attempts=0;
  function clear(){clearTimeout(timer);clearInterval(poll);v.removeEventListener('seeked',done);v.removeEventListener('loadeddata',done)}
  function done(){if(ready()){clear();a.f=f;ok()}}
  function seekPart(part){try{place(a,f,part)}catch{clear();no(Error('seek'))}}
  const timer=setTimeout(()=>{clear();no(Error('seek'))},4000);
  const poll=setInterval(()=>{
   if(ready())return done();
   // Some players round to a boundary, or never dispatch the first seeked.
   if(++attempts===6||attempts===20)seekPart(v.currentTime>=hi ? .2 : .8);
  },80);
  v.addEventListener('seeked',done);v.addEventListener('loadeddata',done);
  seekPart(part);
 })
}
$('estimate').onclick=async()=>{
 if(!s.anchor||busy||cmp())return;
 stop();const start=s.anchor.f,period=Number($('seconds').value);
 const end=period?frame(s,sec(s,start)+period):start;
 if(Object.keys(s.data.points).some(v=>+v>=start&&+v<=end&&Object.entries(P(s,v)).some(([k,p])=>k!=='0'&&p.a))&&
   !confirm('이 구간의 자동 추정 관절을 다시 계산할까요? 직접 찍은 점과 공은 유지됩니다.'))return;
 busy=true;abortPose=false;showOverlays=true;aiming=false;refreshAI();
 $('cancelAI').hidden=false;$('promptAI').textContent='분석 모델을 준비합니다. 영상은 이 기기에서 처리합니다.';
 let count=0,miss=0,summary='';
 try{
  const model=await getPoseEngine();let target=s.anchor;
  const image=document.createElement('canvas'),scale=Math.min(1,1080/Math.max(s.v.videoHeight,s.v.videoWidth));
  image.width=Math.round(s.v.videoWidth*scale);image.height=Math.round(s.v.videoHeight*scale);
  const cx=image.getContext('2d');checkpoint();
  for(let f=start;f<=end&&!abortPose;f++){
   await moveTo(s,f);if(abortPose)break;
   cx.drawImage(s.v,0,0,image.width,image.height);
   const best=closest(candidates(model.detect(image),s.v.videoWidth,s.v.videoHeight),target,count===0);
   const group=s.data.points[f]??={};if(s.data.hands)delete s.data.hands[f];
   for(const k in group)if(k!=='0'&&group[k].a)delete group[k];
   if(best){
    for(const k in best.points)if(!group[k])group[k]=best.points[k];
    target=best;count++;miss=0
   }else if(!count||++miss>=4){summary='선수를 놓쳤습니다. 해당 시점에서 다시 선택하세요.';break}
   $('promptAI').textContent='관절 추정 중  '+(f-start+1)+' / '+(end-start+1)+' 프레임';
   draw();await new Promise(r=>setTimeout(r,0))
  }
  if(!summary&&!abortPose)await moveTo(s,start);
  summary=(abortPose?'중단했습니다. ':'')+count+'프레임 분석. '+(summary||'겹침이 있는 장면은 직접 확인하고 수정하세요.')
 }catch(err){summary=err.message==='seek'?'원하는 프레임을 읽지 못했습니다.':'모델 실행에 실패했습니다. 네트워크와 브라우저를 확인하거나 수동 추적을 이용하세요.'}
 finally{busy=false;$('cancelAI').hidden=true;refresh();$('promptAI').textContent=summary}
};
refresh();help();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
