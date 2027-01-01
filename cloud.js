'use strict';
// Store only analysis data. Credentials and source URLs never enter an export.
function snapshot(a=s){
 if(!a.file||!clips.includes(a)||!isAttack(a.i)&&a.i!==0&&a.i!==1)throw Error('먼저 영상을 선택하세요.');
 return {format:'volley-lab/1',i:a.i,name:a.name,size:a.file.size,width:a.v.videoWidth,height:a.v.videoHeight,
  duration:a.v.duration,data:a.data};
}
function checkSize(n){if(n>4800000)throw Error('4.8 MB 이하의 분석 기록만 열거나 저장할 수 있습니다.')}
function restoreRecord(r){
 if(busy||cmp()||!s.file)throw Error('분석할 영상을 먼저 여세요.');
 if(!r||(r.i!==idx&&!(isAttack(idx)&&isAttack(r.i)))||r.name!==s.name||r.size!==s.file.size||
   (r.width!=null&&(s.v.videoWidth!==r.width||s.v.videoHeight!==r.height||Math.abs(s.v.duration-r.duration)>.05)))
  throw Error('기록을 저장할 때 사용한 탭과 원본 영상이 맞는지 확인하세요.');
 const bad=()=>{throw Error('분석 기록의 형식이나 좌표가 잘못되었습니다.')};
 const d=r.data;
 if(!d||!Array.isArray(d.marks)||d.marks.length>modes().length||!Array.isArray(d.ref)||d.ref.length>4||
  ![6,7].includes(d.hand)||!d.points||typeof d.points!=='object'||!Number.isFinite(d.fps)||d.fps<=0||d.fps>1000)bad();
 if(Math.abs(d.fps-s.data.fps)>.0001)throw Error('기록과 영상의 FPS가 다릅니다. FPS를 확인하세요.');
 const valid=f=>Number.isInteger(f)&&f>=0&&f<s.n;
 let last=-1;
 for(const f of d.marks)if(f!=null){if(!valid(f)||f<last)bad();last=f}
 const point=p=>{
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>s.v.videoWidth||p.y>s.v.videoHeight)bad();
  if(p.quality!=null&&(!Number.isInteger(p.quality)||p.quality<0||p.quality>100))bad();
  return {x:p.x,y:p.y,h:!!p.h,a:!!p.a,...(p.quality!=null?{quality:p.quality}:{}),...(p.filled?{filled:true}:{}),...(p.h&&p.fit?{fit:true}:{}),...(p.h&&p.agreed?{agreed:true}:{})}
 };
 const safe={marks:d.marks.slice(),hand:d.hand,fps:d.fps,ref:d.ref.map(p=>p?point(p):null),points:{}};
 if(!isAttack(idx)&&d.goal)safe.goal=point(d.goal);
 if(isAttack(idx)&&d.auto&&typeof d.auto==='object'){
  safe.auto={near:d.auto.near===true};
  for(const k of ['balls','frames','jumps','filled','recovered'])if(Number.isInteger(d.auto[k])&&d.auto[k]>=0&&d.auto[k]<=s.n)safe.auto[k]=d.auto[k];
  if(d.track){
   safe.track={};
   for(const [f,p] of Object.entries(d.track)){
    if(!valid(+f)||String(+f)!==f)bad();
    safe.track[f]=point(p);if(p.rear)safe.track[f].rear=point(p.rear);
   }
  }
  if(Number.isFinite(d.auto.scale)&&d.auto.scale>0&&d.auto.scale<Math.max(s.v.videoHeight,s.v.videoWidth))safe.auto.scale=d.auto.scale;
  if(typeof Evidence!=='undefined'&&Evidence.valid(d.auto.proof,s.n)){
   const {frames,hand,knees,landing,yaw,elbow,strike}=d.auto.proof;
   safe.auto.proof={frames,hand,knees,landing,yaw,elbow};
   if(strike)safe.auto.proof.strike={hit:strike.hit,other:strike.other,hand:strike.hand,band:strike.band};
  }
  const band=d.auto.kneeBand;
  if(Array.isArray(band)&&band.length===2&&band.every(n=>Number.isInteger(n)&&n>=0&&n<=180)&&band[0]<=band[1])safe.auto.kneeBand=band.slice();
  if(valid(d.auto.isolated))safe.auto.isolated=d.auto.isolated;
  for(const key of ['turn','lift','soles','pinned','indirect'])if(d.auto[key]===true)safe.auto[key]=true;
  if(d.zones){
   safe.zones={};
   for(const [f,q] of Object.entries(d.zones)){
    if(!valid(+f)||String(+f)!==f||!Number.isFinite(q.size)||q.size<=0||q.size>Math.max(s.v.videoWidth,s.v.videoHeight))bad();
    safe.zones[f]={...point(q),size:q.size};
   }
  }
  if(valid(d.auto.descent)&&d.points[d.auto.descent]?.[0]){
   safe.auto.descent=d.auto.descent;
   if(d.auto.bend===d.auto.descent)safe.auto.bend=d.auto.bend;
   const jump=d.auto.jump;
   if(valid(jump?.peak)&&safe.auto.bend===d.marks[4]&&safe.auto.scale)
    safe.auto.jump={peak:jump.peak,recovered:valid(jump.recovered)?jump.recovered:0};
  }
  if(valid(d.auto.bodyPeak)&&d.marks[2]!=null&&d.marks[2]<=d.auto.bodyPeak&&d.auto.bodyPeak<d.marks[5])safe.auto.bodyPeak=d.auto.bodyPeak;
  if(valid(d.auto.set))safe.auto.set=d.auto.set;
  if(d.auto.proxy){
   const {take,land,peak,hit}=d.auto.proxy;
   if(![take,land,peak].every(valid)||take>peak||peak>=land||hit!=null&&(!valid(hit)||hit<take||hit>land))bad();
   safe.auto.proxy={take,land,peak,hit};
   if(d.auto.proxy.shoe===true&&land>take&&take<peak)safe.auto.proxy.shoe=true;
  }
 }
 safe.confirmed=false;
 if(d.contact!=null){
  if(!isAttack(idx)||!valid(d.contact.f)||d.contact.f!==safe.marks[4])bad();
  const {x,y}=point(d.contact);
  safe.contact={x,y,f:d.contact.f};
 }
 if(d.spin&&isAttack(idx)){
  const {start,end,turns}=d.spin;
  if(!valid(start)||start<(safe.marks[4]??Infinity)||end!=null&&(!valid(end)||end<=start)||turns!=null&&(!Number.isInteger(turns)||turns<1||turns>100))bad();
  safe.spin={start,end,turns};
 }
 for(const [f,ps] of Object.entries(d.points)){
  if(!valid(+f)||String(+f)!==f||!ps||typeof ps!=='object')bad();
  const group=safe.points[f]={};
  for(const [i,p] of Object.entries(ps)){if(!/^(?:[0-9]|1[0-3])$/.test(i))bad();group[i]=point(p);
   if(p.bounds!=null){
    if(!['6','7'].includes(i)||!p.h||!p.fit||!Array.isArray(p.bounds)||p.bounds.length!==2||
       !p.bounds.every(x=>Number.isInteger(x)&&x>=0&&x<=180)||p.bounds[0]>p.bounds[1]||p.bounds[1]-p.bounds[0]>38)bad();
    group[i].bounds=p.bounds.slice();
   }
   if(p.world!=null){
    if(!['2','3','8','9'].includes(i)||!Array.isArray(p.world)||p.world.length!==3||!p.world.every(x=>Number.isFinite(x)&&Math.abs(x)<10))bad();
    group[i].world=p.world.slice();
   }}
 }
 if(isAttack(idx)){
  for(const key of ['release','apex'])if(d[key]!=null){if(!valid(d[key]))bad();safe[key]=d[key]}
  if(d.radius!=null){if(!Number.isFinite(d.radius)||d.radius<10||d.radius>500)bad();safe.radius=d.radius}
  if(d.steps!=null){
   if(!Array.isArray(d.steps)||d.steps.length>3)bad();
   safe.steps=d.steps.map(q=>{
    if(!q||![12,13].includes(q.k)||!valid(q.f))bad();
    return {k:q.k,f:q.f};
   });
  }
  if(d.hands!=null){
   if(typeof d.hands!=='object'||Array.isArray(d.hands))bad();
   safe.hands={};
   for(const [f,hand] of Object.entries(d.hands)){
    if(!valid(+f)||String(+f)!==f||!Array.isArray(hand)||hand.length!==21)bad();
    safe.hands[f]=hand.map(q=>{const {x,y}=point(q);return {x,y}});
   }
  }
 }
 stop();checkpoint();s.data=safe;if(safe.auto&&window.quickAnalyze?.simple())zoom=true;preview=-1;showOverlays=true;refresh();seek(safe.auto?.proxy?.hit??safe.marks.find(Number.isInteger)??0);say('분석 기록을 불러왔습니다.');
}
