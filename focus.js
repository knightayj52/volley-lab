'use strict';
const Focus=(()=>{
 let engine,cancel=false;
 async function loadHand(){
  if(engine)return engine;
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs');
  engine=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base+'/wasm'),{
   baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},
   runningMode:'IMAGE',numHands:2,minHandDetectionConfidence:.65,minHandPresenceConfidence:.65
  });
  return engine;
 }
 const palm=hand=>[0,5,9,13,17].reduce((u,i)=>({x:u.x+hand[i].x/5,y:u.y+hand[i].y/5}),{x:0,y:0});
 function choose(sets,box,wrist,len){
  const {x,y,size}=box;
  const options=sets.filter(set=>set.length===21&&set.every(p=>p.x>=0&&p.y>=0&&p.x<=1&&p.y<=1))
   .map(set=>set.map(p=>({x:+(x+p.x*size).toFixed(1),y:+(y+p.y*size).toFixed(1)})))
   .map(hand=>({hand,d:Lab.distance(hand[0],wrist)})).filter(q=>q.d<len*.48)
   .sort((u,v)=>u.d-v.d);
  if(options.length>1&&options[1].d-options[0].d<len*.2)return;
  return options[0]?.hand;
 }
 function handAt(a,f){
  const h=a.data.hands?.[f],k=a.data.hand,p=P(a,f);
  return h&&trusted(p[k])&&trusted(p[k-2])&&Lab.distance(h[0],p[k])<=.5*Lab.distance(p[k],p[k-2])?h:null;
 }
 function overlay(a,pt,scale){
  const p=P(a,a.f),h=handAt(a,a.f);
  for(const [k,col] of [[2,pink],[8,blue]])if(trusted(p[k])&&trusted(p[k+1]))line(ctx,pt(p[k]),pt(p[k+1]),col,5);
  if(h){
   for(const j of [1,5,9,13,17]){
    line(ctx,pt(h[0]),pt(h[j]),green,2);
    for(let i=j;i<j+3;i++)line(ctx,pt(h[i]),pt(h[i+1]),green,2);
   }
   for(const q of h)dot(ctx,pt(q),2,white);
   dot(ctx,pt(palm(h)),4,green);
  }
  if(!cmp()&&$('detailHand').open&&trusted(p[0])&&a.data.radius){
   const q=pt(p[0]);ctx.beginPath();ctx.arc(q.x,q.y,scale*a.data.radius,0,Math.PI*2);
   ctx.lineWidth=2;ctx.strokeStyle=yellow;ctx.stroke();
  }
 }
 function contact(a){
  const [,,take,draw,hit,land]=M(a),k=a.data.hand;
  const lo=draw??take??(hit==null?null:Math.max(0,hit-15));
  if(lo==null)return;
  const hi=Math.min(land??a.n-1,lo+300,a.n-2),list=[];
  for(let f=Math.max(1,lo);f<=hi;f++){
   const p=P(a,f),w=p[k],e=p[k-2],u=P(a,f-1)[0],b=p[0],v=P(a,f+1)[0];
   if(![w,e,u,b,v].every(trusted))continue;
   const len=Lab.distance(w,e),h=handAt(a,f);
   if(len<8)continue;
   const d=Math.min(...(h?[palm(h),...h]:[w]).map(q=>Lab.distance(q,b)));
   const radius=a.data.radius??len*.36;
   if(d>radius+len*(h ? .21 : .85))continue;
   const t=sec(a,f)-sec(a,f-1),dt=sec(a,f+1)-sec(a,f);
   if(!(t>0&&dt>0&&Math.max(t,dt)<=.1))continue;
   const jump=Math.hypot((v.x-b.x)/dt-(b.x-u.x)/t,(v.y-b.y)/dt-(b.y-u.y)/t);
   if(jump*Math.min(t,dt)<Math.max(2,len*.06))continue;
   const score=jump/len/(1+d/len)*(h?1.4:1);
   list.push({f,score,d:Math.round(d),source:h?'손 관절':'손목'});
  }
  list.sort((a,b)=>b.score-a.score);
  if(list.length>1&&list[1].score>.9*list[0].score&&Math.abs(list[1].f-list[0].f)>1)return;
  return list[0];
 }
 // Sample two chromatic contrasts plus luminance along concentric circles.
 const N=72;
 function signature(pixels,w){
  const raw=[];
  for(const radius of [.23,.34,.405]){
   for(let i=0;i<N;i++){
    const t=2*Math.PI*i/N;
    const j=4*(Math.floor(w*(.5+radius*Math.sin(t)))*w+Math.floor(w*(.5+radius*Math.cos(t))));
    const [r,g,b]=[pixels[j],pixels[j+1],pixels[j+2]];
    raw.push([r-g,b-g,(r+g+b)/3]);
   }
  }
  const out=[];
  for(let i=0;i<raw.length;i+=N){
   for(let j=0;j<3;j++){
    const band=raw.slice(i,i+N).map(q=>q[j]),mean=band.reduce((u,v)=>u+v)/N;
    out.push(...band.map(v=>v-mean));
   }
  }
  const norm=Math.hypot(...out);
  return norm/Math.sqrt(out.length)>=10?out.map(v=>v/norm):null;
 }
 function shift(u,v){
  if(!u||!v)return;
  const scores=[];
  for(let k=-N/2;k<N/2;k++){
   let score=0;
   for(let i=0;i<u.length;i++)score+=u[i]*v[i-i%N+(i%N+k+N)%N];
   scores.push({k,score});
  }
  scores.sort((a,b)=>b.score-a.score);
  const best=scores[0];
  if(Math.abs(best.k)>=N/4||best.score<.8||scores.some(q=>Math.abs(q.k-best.k)>2&&q.score>best.score-.06))return;
  return best.k/N;
 }
 function spin(seq){
  if(seq.length<4)return;
  const rates=[];
  for(let i=1;i<seq.length;i++){
   const turns=shift(seq[i-1].data,seq[i].data),dt=seq[i].t-seq[i-1].t;
   if(!turns||!(dt>0&&dt<=.1))return;
   rates.push(turns*60/dt);
  }
  const mean=rates.reduce((x,y)=>x+y)/rates.length;
  if(rates.some(r=>Math.abs(r-mean)>.35*Math.abs(mean)))return;
  return Math.round(mean);
 }
 async function scan(mode){
  if(busy||cmp()||!isAttack(idx)||!s.n)return;
  const a=s,origin=a.f,k=a.data.hand,r=a.data.radius,hit=M(a)[4],hand=mode==='hand';
  const start=hand?origin:hit+1,end=Math.min(a.n-1,start+(hand?20:5));
  if(!hand&&(!r||hit==null))return say('타격 시점과 원본 공 반지름을 먼저 지정하세요.');
  if(hand&&(!trusted(P(a,start)[k])||!trusted(P(a,start)[k-2])))return say('현재 프레임부터 타격 팔꿈치와 손목을 표시하세요.');
  stop();busy=true;cancel=false;showOverlays=true;
  $('haltScan').hidden=false;
  const status=$('scanState'),canvas=document.createElement('canvas'),buf=canvas.getContext('2d',{willReadFrequently:true});
  canvas.width=canvas.height=hand?384:96;
  const {videoWidth:w,videoHeight:h}=a.v,seq=[],found={};
  status.textContent=hand?'손 모델 준비 중…':'무늬 비교 중…';
  try{
   const model=hand?await loadHand():null;
   for(let f=start;f<=end&&!cancel;f++){
    const p=P(a,f),q=hand?p[k]:p[0];
    if(!trusted(q)||hand&&!trusted(p[k-2])){if(hand)continue;break}
    const len=hand?Lab.distance(q,p[k-2]):r;
    if(len<10){if(hand)continue;break}
    const size=hand?Math.min(len*3,w,h):r*2;
    const x=clamp(q.x-size/2,0,w-size),y=clamp(q.y-size/2,0,h-size);
    if(!hand&&(x!==q.x-r||y!==q.y-r||size>Math.min(w,h)))break;
    status.textContent=(hand?'손 관절 추정 ':'공 무늬 비교 ')+(f-start+1)+' / '+(end-start+1);
    await moveTo(a,f);if(cancel)break;
    buf.drawImage(a.v,x,y,size,size,0,0,canvas.width,canvas.height);
    if(hand){
     const result=choose(model.detect(canvas).landmarks,{x,y,size},q,len);
     if(result)found[f]=result;
    }else seq.push({t:sec(a,f),data:signature(buf.getImageData(0,0,96,96).data,96)});
    await new Promise(resolve=>setTimeout(resolve,0));
   }
   if(cancel){status.textContent='분석을 중단했습니다.';return}
   if(hand){
    const count=Object.keys(found).length;
    if(count){
     checkpoint();a.data.hands??={};
     for(let f=start;f<=end;f++)delete a.data.hands[f];
     Object.assign(a.data.hands,found);
    }
    status.textContent=count+'프레임에서 손을 찾았습니다. 녹색 손가락과 손바닥 중심이 맞는지 확인하세요.';
   }else{
    const rpm=spin(seq);
    status.textContent=rpm?'무늬 회전 후보 · '+Math.abs(rpm)+' RPM · 화면 '+(rpm>0?'시계':'반시계')+' 방향 · '+seq.length+'프레임. 실제 회전축과 다를 수 있습니다.':
     '추정 보류 · 연속 공 중심, 반지름, 무늬의 대비와 반복을 확인하세요.';
   }
  }catch{status.textContent='분석을 마치지 못했습니다. 프레임 이동과 모델 연결 상태를 확인하세요.'}
  finally{const message=status.textContent;try{await moveTo(a,origin)}catch{}busy=false;$('haltScan').hidden=true;refresh();status.textContent=message}
 }
 $('haltScan').onclick=()=>{cancel=true};
 $('scanHand').onclick=()=>scan('hand');
 $('scanSpin').onclick=()=>scan('spin');
 return {choose,palm,handAt,overlay,contact,signature,shift,spin};
})();
