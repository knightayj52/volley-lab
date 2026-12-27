'use strict';
// Keep camera-plane tilt and model-inferred transverse rotation in separate series.
const Lab=(()=>{
 const distance=(u,v)=>Math.hypot(v.x-u.x,v.y-u.y);
 const wrap=x=>((x%360+540)%360)-180;
 const lag=(a,f,g)=>f==null||g==null?null:Math.round(1000*(sec(a,g)-sec(a,f)));
 function axis(p,k,depth){
  const u=p[k],v=p[k+1];
  if(!trusted(u)||!trusted(v))return null;
  if(depth&&(!u.world||!v.world))return null;
  const dx=depth?v.world[0]-u.world[0]:v.x-u.x;
  const dy=depth?v.world[2]-u.world[2]:u.y-v.y;
  return Math.hypot(dx,dy)<(depth ? .06 : 5)?null:Math.atan2(dy,dx)*180/Math.PI;
 }
 function chain(a){
  const [,plant,take,draw,hit]=M(a),start=plant??take??draw,k=a.data.hand;
  const empty={peaks:[],rows:[],start,hit};
  if(start==null||!(hit>start)||hit-start>1200||hit-start<4)return empty;
  const frames=Array.from({length:hit-start+1},(_,i)=>start+i);
  const depth=frames.some(f=>[2,3,8,9].some(j=>P(a,f)[j]?.world));
  const rows=frames.map(f=>{
   const p=P(a,f),h=axis(p,8,depth),b=axis(p,2,depth);
   const arm=[p[k-4],p[k-2],p[k]];
   const elbow=arm.every(trusted)?parseInt(angle(...arm)):null;
   return {f,t:sec(a,f),h,b,elbow:Number.isFinite(elbow)?elbow:null,w:trusted(p[k])?p[k]:null,
    sep:h!=null&&b!=null?wrap(b-h):null,rates:[]};
  });
  const o={...empty,rows,depth};
  for(const key of ['h','b']){
   const valid=rows.every((r,i)=>r[key]!=null&&(!i||Math.abs(wrap(r[key]-rows[i-1][key]))<=55));
   if(!valid)continue;
   let offset=0;
   for(const [i,row] of rows.entries()){
    if(i)offset+=wrap(row[key]-rows[i-1][key]);
    row[key+'Delta']=Math.round(offset);
   }
   o[key+'Range']=Math.round(Math.max(...rows.map(r=>r[key+'Delta']))-Math.min(...rows.map(r=>r[key+'Delta'])));
  }
  // Central differences. A single bad landmark must not be bridged.
  for(let i=1;i<rows.length-1;i++){
   const l=rows[i-1],q=rows[i],r=rows[i+1],dt=r.t-l.t;
   if(!(l.t<q.t&&q.t<r.t)||Math.max(q.t-l.t,r.t-q.t)>.1)continue;
   ['h','b','elbow','w'].forEach((key,j)=>{
    if([l,q,r].some(x=>x[key]==null))return;
    if(key==='w')q.rates[j]=(distance(l.w,q.w)+distance(q.w,r.w))/dt;
    else if(key==='elbow')q.rates[j]=Math.max(0,(r.elbow-l.elbow)/dt);
    else{
     const x=wrap(q[key]-l[key]),y=wrap(r[key]-q[key]);
     if(Math.max(Math.abs(x),Math.abs(y))<=55)q.rates[j]=Math.abs(x+y)/dt;
    }
   });
  }
  for(let j=0;j<4;j++){
   const window=rows.slice(1,-1).filter(q=>j<2||q.f>=(draw??take??start));
   if(window.length<3||window.some(q=>!Number.isFinite(q.rates[j])))continue;
   const peak=window.reduce((u,v)=>u.rates[j]>=v.rates[j]?u:v);
   if(peak.rates[j]<(j===3?10:5))continue;
   const near=window.filter(q=>q.rates[j]>=peak.rates[j]*.98);
   if(near.at(-1).f-near[0].f>1)continue;
   o.peaks.push({j,f:peak.f,rate:Math.round(peak.rates[j]),ms:lag(a,hit,peak.f)});
  }
  const at=j=>o.peaks.find(q=>q.j===j)?.f;
  if(depth)o.turn=lag(a,at(0),at(1));
  o.arm=lag(a,at(2),at(3));
  o.link=depth?lag(a,at(1),at(2)):null;
  o.peaks.sort((u,v)=>u.f-v.f);
  if(o.hRange!=null&&o.bRange!=null&&rows.every(q=>q.sep!=null&&Math.abs(q.sep)<100)){
   const peak=rows.reduce((u,v)=>Math.abs(u.sep)>=Math.abs(v.sep)?u:v);
   o.max=Math.round(Math.abs(peak.sep));o.maxFrame=peak.f;
   o.end=Math.round(Math.abs(rows.at(-1).sep));
  }
  return o;
 }
 function timing(a){
  const [stride,,take,,hit]=M(a),{release,apex}=a.data;
  const invalid=release!=null&&hit!=null&&release>=hit||apex!=null&&
   ((hit!=null&&apex>=hit)||(release!=null&&release>=apex));
  if(invalid)return {invalid:true};
  const top=apex??observedTop(a)?.f,flight=lag(a,release,hit);
  const jump=lag(a,release,take);
  return {release,top,flight,jump,run:lag(a,release,stride),relative:lag(a,top,take),
   finish:lag(a,top,hit),percent:flight>0&&jump!=null?Math.round(jump/flight*100):null};
 }
 // Three alternating ankle contacts. Require movement followed by a near-floor pause.
 function feet(a){
  const end=M(a)[2],start=M(a)[0]??Math.max(0,end-300),out=[];
  if(end==null||!(end>start)||end-start>1200)return out;
  for(const k of [12,13]){
   const ys=[];
   for(let f=start;f<=end;f++)if(trusted(P(a,f)[k]))ys.push(P(a,f)[k].y);
   if(ys.length<5)continue;
   const floor=Math.max(...ys),tol=Math.max(3,a.v.videoHeight*.012);
   let moving=false;
   for(let f=start+1;f<end;f++){
    const [l,p,r]=[f-1,f,f+1].map(i=>P(a,i)[k]);
    if(![l,p,r].every(trusted)){moving=false;continue}
    if(l.y<floor-tol||distance(l,p)>tol)moving=true;
    if(moving&&p.y>=floor-tol&&distance(p,r)<=tol*.6){
     out.push({k,f});moving=false;
    }
   }
  }
  const seq=[];
  for(const q of out.sort((l,r)=>r.f-l.f)){
   const prev=seq.at(-1);
   if(!prev||(prev.k!==q.k&&lag(a,q.f,prev.f)>=65))seq.push(q);
   if(seq.length===3)break;
  }
  return seq.length===3?seq.reverse():[];
 }
 function steps(a,seq=a.data.steps||[]){
  if(seq.length!==3||seq.some(({k,f},i)=>!trusted(P(a,f)[k])||
   f<(M(a)[0]??0)||f>(M(a)[2]??a.n-1)||i&&(seq[i-1].k===k||seq[i-1].f>=f)))return;
  return seq.slice(1).map(({k,f},i)=>{
   const prev=seq[i];
   return {ms:lag(a,prev.f,f),px:Math.round(Math.abs(P(a,f)[k].x-P(a,prev.f)[prev.k].x))};
  });
 }
 function training(a,c,t,b){
  const tips=[],tick=Math.ceil(1000/a.data.fps);
  if(c.link!=null&&Math.abs(c.link)>tick)tips.push('팔꿈치가 가장 빠르게 펴진 시점은 어깨 회전 속도 정점보다 '+Math.abs(c.link)+' ms '+(c.link<0?'앞입니다. 팔 당김이 끝나기 전에 팔을 펴기 시작하는지 확인하세요.':'뒤입니다. 두 장면에서 타격 손이 머리와 얼마나 떨어져 있는지 비교하세요.'));
  if(c.max!=null)tips.push((c.depth?'어깨·골반 회전 차이 추정':'화면상 어깨·골반 기울기 차이')+'가 최대 '+c.max+'°에서 타격 때 '+c.end+'°로 변했습니다. 최대 차이 장면과 타격을 번갈아 보며 몸통과 팔의 연결을 확인하세요.');
  if(c.turn!=null)tips.push(Math.abs(c.turn)<=tick?'골반과 어깨의 회전 속도 정점은 약 한 프레임 이내입니다. 선후를 단정하기 어렵습니다.':
   '어깨 회전 속도 정점이 골반보다 '+Math.abs(c.turn)+' ms '+(c.turn<0?'앞섭니다.':'늦습니다.')+' 같은 방향의 가벼운 모의 스윙 3회에서 두 정점의 순서가 반복되는지 확인하세요.');
  if(c.arm!=null)tips.push('암스윙 연습 · '+(c.arm < -tick?'손목 속도가 먼저 정점에 이릅니다. 팔꿈치가 펴지기 전 손목이 앞서 나오는지':'팔꿈치가 펴지는 구간과 손목이 빨라지는 구간이 언제 겹치는지')+' 0.25배속으로 살펴보고, 팔 당김부터 타격까지 공 없이 3회 재현하세요.');
  if(t.invalid)tips.push('릴리스 → 공 정점 → 타격 순서를 다시 지정하세요.');
  else if(t.jump!=null)tips.push('토스 호흡 · 릴리스 '+(t.jump<0?'전 ':'후 ')+Math.abs(t.jump)+' ms에 도약했습니다. 같은 높이로 3번 토스하고 '+(t.relative==null?'공 정점을 표시해 도약 시차를 비교하세요.':'도약 시차가 가장 일정했던 두 시도의 타점을 비교하세요.'));
  if(b)tips.push('발 디딤 연습 · '+(b[1].ms===b[0].ms?'두 걸음에 걸린 시간이 같습니다.':'마지막 걸음은 직전보다 '+Math.abs(b[1].ms-b[0].ms)+' ms '+(b[1].ms>b[0].ms?'더 걸렸습니다.':'짧았습니다.'))+' 바닥에 발 위치를 표시해 같은 리듬으로 도움닫기를 3회 반복하세요.');
  if(!tips.length)tips.push('다음 시도 · 발 디딤부터 타격까지 어깨, 골반, 타격 팔의 관절을 추적하고 토스 릴리스를 표시하세요.');
  return tips;
 }
 return {chain,axis,timing,steps,feet,training,lag,distance};
})();
