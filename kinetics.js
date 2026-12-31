'use strict';
// Pose-only pass. A wrist peak is a review point, never a measured ball contact.
const Kinetics=(()=>{
 const med=xs=>{const sorted=xs.filter(Number.isFinite).sort((a,b)=>a-b);return sorted[sorted.length>>1]};
 const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 const valid=p=>p&&!p.filled&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 const pair=(p,i)=>valid(p[i])&&valid(p[i+1])?{x:(p[i].x+p[i+1].x)/2,y:(p[i].y+p[i+1].y)/2,h:p[i].h||p[i+1].h||!trusted(p[i])||!trusted(p[i+1])}:null;
 function series(a,r,spots={}){
  return Array.from({length:a.n},(_,f)=>{
   const p=P(a,f),head=p[1],pel=pair(p,8),chest=pair(p,2);
   const zone=a.data.zones?.[f]||spots?.[f];
   const ok=valid(head)&&pel&&chest&&pel.y-head.y>r*1.05&&pel.y-head.y<r*3.95;
   if(!ok&&!zone)return;
   const ankle=Math.max(...[12,13].map(i=>p[i]).filter(v=>valid(v)&&ok&&v.y>pel.y+.55*r&&v.y<pel.y+4*r).map(v=>v.y));
   const center=ok?{x:(pel.x+chest.x)/2,y:(pel.y+chest.y)/2}:zone;
   const raised=ok&&[6,7].some(j=>trusted(p[j])&&trusted(p[j-2])&&p[j].y<chest.y-.15*r&&gap(p[j],p[j-2])<1.85*r);
   return {f,t:sec(a,f),p,head:ok?head:null,h:ok?pel.y:null,ankle,raised,center,ok};
  }).filter(Boolean);
 }
 // Use presentation times instead of counting samples in each time window.
 function find(a,r,spots,scale=1){
  if(!(r>0))return;
  const all=series(a,r,spots);
  let best;
  for(let i=0;i<all.length;i++){
   const v=all[i],groups=[[],[],[]];
   let lo=i,hi=i;
   while(lo>0&&v.t-all[lo-1].t<=.58*scale)lo--;
   while(hi+1<all.length&&all[hi+1].t-v.t<=.58*scale)hi++;
   for(let j=lo;j<=hi;j++){
    const q=all[j],d=(q.t-v.t)/scale;
    if(Math.abs(d)<.106)groups[1].push(q);
    else if(Math.abs(d)>.305)groups[d<0?0:2].push(q);
   }
   if(groups.some(g=>g.length<2||g.at(-1).t-g[0].t<.047))continue;
   const delta=fn=>{
    const [l,m,h]=groups.map(g=>med(g.map(fn)));
    return (Math.min(l,h)-m)/r;
   };
   const rise=delta(q=>q.center.y),up=delta(q=>q.head?.y),legs=delta(q=>q.ankle);
   if(!(rise>.28)||!groups[0].some(q=>q.ok))continue;
   const overhead=groups[1].filter(q=>q.raised).length/groups[1].length;
   const score=rise+.4*Math.max(-.5,up||0)+.46*Math.max(-.5,legs||0)+overhead*.72+
    (med(groups[1].map(q=>q.center.y))-v.center.y)/r*.32;
   if(!best||score>best.score)best={score,f:v.f,x:v.head?.x??v.center.x,y:v.head?.y??v.center.y-1.44*r,rise,up,legs,overhead};
  }
  return best;
 }
 function finish(a,meta,spots){
  const r=meta.scale;
  if(!r)return;
  const marks=a.data.marks,proxy=meta.proxy;
  if(proxy||marks[2]!=null&&marks[5]>marks[2])return;
  // Slow-motion recordings can spend more than a second above the floor.
  // Recheck separated windows without treating playback seconds as real time.
  if(attempt(a,meta,spots,2.65))return;
  attempt(a,meta,spots,1);
 }
 function attempt(a,meta,spots,scale){
  const r=meta.scale,wide=scale>1;
  const peak=find(a,r,spots,scale);
  if(!peak||peak.rise<.38||!(peak.legs>.32&&peak.up>.28))return;
  const all=series(a,r,spots).filter(q=>q.ok),t=sec(a,peak.f);
  const near=all.filter(q=>Math.abs(q.t-t)<.16);
  const reach=all.some(q=>Math.abs(q.t-t)<.26*scale&&q.raised);
  if(near.length<2||!reach&&!(peak.legs>.7&&peak.up>.66&&peak.rise>.62))return;
  if(wide&&!(peak.legs>.55&&peak.up>.32&&peak.rise>.55))return;
  const edge=dir=>{
   const side=all.filter(q=>(q.t-t)*dir>0&&(q.t-t)*dir<.6*scale);
   const feet=side.filter(q=>Math.abs(q.t-t)>.33*scale).map(q=>q.ankle).filter(Number.isFinite).sort((a,b)=>a-b);
   if(feet.length<2)return;
   // Estimate the two floor levels separately. During an approach away
   // from the camera the early stride can be well below the last step.
   const local=side.filter(q=>Math.abs(q.t-t)>.22&&Math.abs(q.t-t)<.47);
   const ground=wide?feet[Math.floor(feet.length*.71)]:reach?med(feet):med(local.map(q=>q.ankle))??med(feet);
   const tolerance=wide?(dir<0?.12:.22):(!reach&&dir<0?.45:.23);
   if(!Number.isFinite(ground))return;
   if(dir<0)side.reverse();
   for(let i=0;i<side.length-1;i++){
    const q=side[i],next=side[i+1];
    if(Math.abs(next.t-q.t)>.13||Math.abs(q.t-t)<.085||q.ankle<ground-tolerance*r||next.ankle<ground-.4*r)continue;
    return q.f+(dir<0?1:0);
   }
  };
  const take=edge(-1),land=edge(1);
  if(take==null||land==null||take>=peak.f||land<=peak.f||sec(a,land)-sec(a,take)<.2||sec(a,land)-sec(a,take)>.95*scale||wide&&sec(a,land)-sec(a,take)<=.95)return;
  const air=all.filter(q=>q.f>=take&&q.f<=land);
  if(air.length<.74*(land-take)||air.some((q,i)=>i&&gap(q.center,air[i-1].center)>r*Math.min(2.15,.75+15*(q.t-air[i-1].t))))return;
  const plant=all.filter(q=>q.f<take&&sec(a,take)-q.t<.32*scale).sort((x,y)=>y.h-x.h)[0];
  if(!plant)return;
  a.data.marks=[null,plant.f,take,null,null,land];
  meta.lift=true;meta.jumps=1;meta.bodyPeak=peak.f;
  if(!reach||air.length<.87*(land-take+1))meta.indirect=true;
  return true;
 }
 // Search inside a lost track, never replace a visible selection with a
 // stronger jump elsewhere. Unconfirmed alternatives are only crop seeds.
 function candidate(a,meta,frames,spots){
  const r=meta.scale;
  const options={...a.data.points};
  for(const [i,z] of Object.entries(a.data.zones||{})){
   const alt=(frames[i]||[]).filter(q=>q.points[1]&&hip(q.points)&&gap(q,z)<3.4*r&&Math.abs(q.x-z.x)<(frames[i]?.length===1?3.15:1.32)*r&&q.radius<1.55*r);
   const s=alt.sort((x,y)=>gap(x,z)-gap(y,z))[0];
   if(s)options[i]=s.points;
  }
  const alt={...a,data:{...a.data,points:options}};
  const p=find(alt,r,spots);
  return p?.score>.84&&p.rise>.35?p:null;
 }
 // Review anchors are independent of the measured marks. A fallback playback
 // point is never written as a contact, a hand speed or an approach time.
 function review(a,base){
  const m=a.data.auto,r=m.scale,frames=base.frames.slice(),t=f=>sec(a,f);
  const time=f=>t(f).toFixed(2)+'초',span=(l,h)=>(t(h)-t(l)).toFixed(2)+'초';
  const [,,take,,hit,land]=frames,all=series(a,r);
  const air=all.filter(q=>q.f>=take&&q.f<land);
  const before=all.filter(q=>q.f<take&&t(take)-q.t<1.35);
  const slow=t(land)-t(take)>.95;
  const floor=!!(m.indirect||m.proxy&&!m.proxy.shoe),hasHit=!!(hit!=null&&hit>take&&hit<land&&(m.near||m.turn||m.proxy?.hit!=null||a.data.contact?.f===hit));
  const clear=air.filter(q=>trusted(pair(q.p,8)));
  const high=clear.map(q=>({f:q.f,h:med(clear.filter(v=>Math.abs(v.t-q.t)<=Math.max(.054,1.15/a.data.fps)).map(v=>v.h))}));
  const highest=high.filter(q=>high.some(p=>Math.abs(q.f-p.f)===1&&Math.abs(q.h-p.h)<.4*r)).sort((a,b)=>a.h-b.h)[0]?.f;
  const peak=[m.jump?.peak,m.bodyPeak,m.proxy?.peak,highest].find(f=>f>take&&f<land)??frame(a,(t(take)+t(land))/2);
  const hand=a.data.hand||7;
  const arms=[];
  for(const j of [hand,13-hand])for(const q of air){
   const w=q.p[j],e=q.p[j-2],s=q.p[j-4];
   if(![w,e,s].every(trusted)||w.y>s.y-.12*r||gap(w,e)>1.78*r||gap(e,s)>1.94*r)continue;
   arms.push({f:q.f,j,w,e,s});
  }
  const reliable=arms.filter(u=>arms.some(v=>u.j===v.j&&Math.abs(v.f-u.f)===1&&gap(v.w,u.w)<1.8*r));
  // A forearm below the eyes after the swing is not the apex.
  const wrist=reliable.filter(headVisible).sort((u,v)=>u.w.y-v.w.y)[0];
  function headVisible(u){
   const face=P(a,u.f)[1];
   return trusted(face)&&u.w.y<=face.y+.08*r;
  }
  const target=hasHit?hit:(wrist?.f??peak);
  if(!hasHit)frames[4]=null;
  if(frames[1]==null)frames[1]=before.filter(q=>t(take)-q.t<.35&&trusted(pair(q.p,8))).sort((a,b)=>b.h-a.h)[0]?.f??null;
  const plant=frames[1];
  // In long replays use a comparable window of sustained approach travel,
  // even when the stride detector returned no mark. Do not change raw marks.
  if(slow&&plant!=null&&a.data.marks[0]==null){
   const start=frame(a,Math.max(0,t(plant)-Math.min(2,.9*(t(land)-t(take)))));
   const run=all.filter(q=>q.f>=start&&q.f<plant&&trusted(q.head));
   const left=run[0]?.head,right=run.at(-1)?.head;
   if(run.length>.7*(plant-start)&&left&&right&&Math.abs(right.x-left.x)>1.45*r&&
      run.filter((q,i)=>i&&(q.head.x-run[i-1].head.x)*Math.sign(right.x-left.x)>0).length>.63*run.length)frames[0]=run[0].f;
  }
  if(frames[0]==null&&plant!=null){
   frames[0]=before.find(q=>q.f<plant&&t(plant)-q.t>.16&&trusted(q.head)&&trusted(P(a,plant)[1])&&gap(q.head,P(a,plant)[1])>.8*r)?.f??null;
  }
  let draw=frames[3];
  if(draw==null||draw<=take||draw>=target){
   draw=reliable.filter(u=>u.f>take&&u.f<target&&(wrist==null||u.j===wrist.j))
    .sort((a,b)=>Math.abs(b.e.x-b.s.x)-Math.abs(a.e.x-a.s.x))[0]?.f??null;
  }
  frames[3]=draw;
  const stride=frames[0],arm=draw!=null?reliable.find(q=>q.f===draw&&q.j===(hasHit?hand:wrist?.j)):null;
  const joints={...base.joints};
  if(!hasHit)delete joints.elbow;
  if(m.indirect){delete joints.knee;delete joints.kneeNote}
  const screen=x=>x>0?'오른쪽':'왼쪽';
  const cues=[],weights=[],rows=[];
  function add(name,at,basis,status,detail,tip,weight=0,level='추정',label){
   const check={name,status,detail,tip};
   const f=at??null;
   rows.push({name,f,label:label??(at==null?'미확인':time(at)),level,basis,detail,tip,check});
   weights.push(weight);cues.push([status,detail,tip]);
  }
  const head=f=>f==null?null:P(a,f)[1];
  const s=head(stride),p=head(plant);
  const mid=stride!=null&&plant!=null?head(frame(a,(t(stride)+t(plant))/2)):null;
  const approach=trusted(s)&&trusted(p)&&gap(s,p)>r*.72;
  const faster=approach&&trusted(mid)&&Math.abs(mid.x-p.x)>Math.max(.85*r,Math.abs(s.x-mid.x)*1.45)&&(mid.x-s.x)*(p.x-mid.x)>0;
  const slowing=!slow&&approach&&trusted(mid)&&gap(s,mid)>1.5*r&&gap(mid,p)<gap(s,mid)*.48&&Math.abs(s.x-p.x)>2*r;
  add('도움닫기',stride,'디딤 전 머리와 두 발의 이동',slowing?'디딤 직전 이동이 줄어들었어요':faster?'디딤 직전에 더 많이 이동했어요':approach?'마지막 두 걸음을 확인하세요':'도움닫기 시작은 불분명해요',
   approach?'디딤까지 '+span(stride,plant)+(faster||slowing?' · 앞뒤 절반의 화면 이동 비교':' · 머리 이동 기준'):'한 방향에서 본 이동만으로 속도를 판단하기 어려워요.',
   slowing?'공을 기다리며 멈췄다면 첫발을 조금 늦춰 보세요. 같은 토스에서 끊김이 줄어드는지 보세요.':'마지막 두 걸음을 소리 내어 짚어 보세요. 두 번째 발까지 한 번에 이어지는지 보세요.',slowing?3:0,approach?'추정':'확인 필요');
  const wait=plant!=null?t(take)-t(plant):0;
  const backs=before.filter(q=>plant!=null&&Math.abs(t(plant)-q.t)<.14&&[6,7].every(j=>trusted(q.p[j])&&trusted(q.p[j-4])));
  const held=!slow&&wait>.32&&wait<.75&&backs.length>=2;
  add('발 디딤',plant,'골반이 낮아진 장면 또는 발 간격',held?'디딤과 점프 사이를 확인하세요':plant!=null?'발을 디디고 몸을 밀어 올려요':'디딤 위치가 가려졌어요',
   plant!=null?'디딤 후보에서 '+(floor?'상승':'도약')+'까지 '+span(plant,take)+(joints.knee?' · 무릎 내각 약 '+joints.knee:' · 무릎 각도 미확인'):'무릎과 발목 위치를 함께 확인하기 어려워요.',
   held?'바닥을 짚고 기다리는지 보세요. 같은 토스에서 발을 모으면서 양팔을 올려 보세요.':'마지막 발을 디딜 때 무릎이 굽혀지고, 양팔을 올리며 펴지는지 확인하세요.',held?2:0,plant!=null?'추정':'확인 필요');
  // Compare horizontal travel to this athlete's on-screen torso, never to image resolution.
  const hipAt=f=>pair(P(a,f),8),u=hipAt(take),v=hipAt(land);
  const torso=med(all.filter(q=>q.f>=take-3&&q.f<=land+3&&trusted(pair(q.p,8))&&trusted(pair(q.p,2))).map(q=>gap(pair(q.p,2),pair(q.p,8))));
  const both=!floor&&trusted(u)&&trusted(v)&&torso>.65*r;
  const shift=both?(v.x-u.x)/torso:null;
  const across=!slow&&both&&Math.abs(shift)>.86;
  const amount=both?Math.abs(shift)<.25?'좌우 이동이 몸통 길이의 ¼보다 작아요.':'골반이 화면 '+screen(shift)+'으로 몸통 길이의 약 '+Math.abs(shift).toFixed(1)+'배 이동했어요.':'두 발과 골반이 함께 보이지 않아 쏠림 판단은 보류했어요.';
  add('도약',take,floor?'몸의 높이로 추정한 상승 구간':m.soles||m.proxy?.shoe?'신발의 바닥 이탈':'발목과 골반의 동반 상승',
   slow?'영상 속 도약과 착지 구간이에요':floor?'발이 가려져 상승 구간만 표시해요':across?'뛴 곳과 내려온 곳이 달라요':'도약부터 착지까지 '+span(take,land),
   slow?'재생 속도를 확인하세요. 실제 체공시간은 보류했어요.':amount,across?'착지 뒤에도 밀릴 때만 마지막 보폭을 조금 줄여 보세요. 바닥 선을 기준으로 비교하세요.':'바닥 선을 기준으로 점프한 자리와 내려온 자리를 비교해 보세요. 이동만으로 쏠림을 단정할 수 없어요.',across?3:0,floor?'확인 필요':'추정');
  const low=!slow&&arm&&arm.e.y-arm.s.y>.35*r&&reliable.some(q=>q.j===arm.j&&Math.abs(q.f-draw)===1&&q.e.y-q.s.y>.28*r);
  const range=draw??Math.max(take,frame(a,(t(take)+t(target))/2));
  add('팔 당기기',range,'어깨·팔꿈치·손목의 연속 위치',
   low?'팔꿈치가 어깨 아래에 남아 있어요':arm?'팔꿈치와 어깨 높이를 비교하세요':'팔을 준비하는 구간이에요',
   arm?'팔꿈치가 어깨 '+(Math.abs(arm.e.y-arm.s.y)<.22*r?'높이 부근에 있어요.':arm.e.y>arm.s.y?'아래에 보여요.':'위에 보여요.'):'타격 팔의 관절이 끊겨 각도는 판단하지 않았어요.',
   low?'팔을 몸 옆에 둔 채 급하게 뻗는지 보세요. 반대 손으로 공을 가리키며 팔을 미리 준비해 보세요.':'반대 손이 내려갈 때 타격 팔이 앞으로 나오는지 느린 화면으로 확인하세요.',low?3:0,arm?'추정':'구간만 표시',arm?time(draw):time(take)+'~'+time(target));
  const delta=hasHit&&highest!=null?t(hit)-t(highest):null;
  const close=Math.max(.075,1.55/a.data.fps);
  const enough=delta!=null&&clear.length>=Math.max(4,.68*(land-take))&&t(land)-t(take)<.96&&
   clear.some(q=>Math.abs(q.f-target)<=1)&&!floor&&!m.proxy;
  const late=enough&&delta>close,early=enough&&delta< -close;
  const source=hasHit?(m.near?'손목과 공의 근접':m.turn||m.proxy?'공의 방향 변화':'직접 지정'):wrist?'손목 최고점':'공중 구간';
  const hitTitle=hasHit?'타격 후보':wrist?'손 최고점':'공중 구간';
  add(hasHit?'타격 후보':'팔 뻗기',target,source+' · 손 접촉 미확인',
   late?'골반 정점 뒤에 타격 후보가 보여요':early?'몸이 올라갈 때 타격 후보가 보여요':hasHit?(enough?'골반 정점 부근의 타격 후보예요':'손과 공이 만나는지 확인하세요'):wrist?'손이 가장 높을 때를 표시했어요':'타격 시점은 확인하지 못했어요',
   hasHit?(enough?'골반 정점과 약 '+Math.abs(delta).toFixed(2)+'초 차이 · '+source+' 기준':source+'로 고른 장면이에요. 손 접촉은 미확인입니다.'):wrist?'도약 후 '+span(take,target)+'에 손이 가장 높아요. 접촉은 미확인이에요.':'손과 공이 함께 보이지 않아 타격 시간은 계산하지 않았어요.',
   late||early?'같은 토스로 세 번 비교하세요. 매번 같다면 도약을 조금 '+(late?'늦춰':'앞당겨')+' 정점과의 차이가 줄어드는지 보세요.':hasHit?'앞뒤 한 장씩 넘겨 손과 공이 가장 가까운 순간을 보세요.':'팔을 위로 뻗는 순간을 다시 보세요. 공이 보이지 않으면 타점이나 타격 속도는 판단할 수 없어요.',
   late||early?3:0,hasHit?'접촉 미확인':wrist?'손목 추정':'구간만 표시',hasHit||wrist?time(target):time(take)+'~'+time(land));
  const after=all.filter(q=>q.t-t(land)>.12&&q.t-t(land)<.29&&trusted(pair(q.p,8)));
  const drift=both&&after.length>=2?(med(after.map(q=>pair(q.p,8).x))-v.x)/torso:null;
  const moves=!slow&&drift!=null&&Math.abs(drift)>.32&&drift*shift>0;
  const over=after.filter(q=>{
   const [l,h]=[q.p[12],q.p[13]];if(!trusted(l)||!trusted(h)||Math.abs(l.x-h.x)<.35*r)return false;
   const x=pair(q.p,8).x;
   return x<Math.min(l.x,h.x)-.22*r||x>Math.max(l.x,h.x)+.22*r;
  }).length;
  const outside=!slow&&!floor&&over>=Math.max(2,.65*after.length);
  add('착지',land,floor?'몸의 하강 구간 끝':'발의 높이 복귀와 골반 이동',
   outside?'착지 뒤 골반이 발 바깥에 보여요':moves?'착지 뒤에도 같은 쪽으로 움직여요':floor?'착지 순간은 발이 가려졌어요':'착지 직후 균형을 확인하세요',
   outside?'여러 장에서 골반 중심이 화면상 두 발 사이를 벗어났어요.':drift!=null?'착지 직후 좌우 이동은 몸통 길이의 약 '+Math.abs(drift).toFixed(1)+'배예요.':'착지 후 골반이나 발이 가려져 균형을 단정할 수 없어요.',
   moves||outside?'다음 동작으로 넘어가는 상황이 아니라면 낮은 점프부터 착지 후 한 박자 멈춰 보세요.':'발이 닿은 뒤 무릎과 엉덩이가 함께 굽혀지는지 보세요. 같은 자리에서 한 박자 멈춰 보세요.',moves||outside?4:0,floor?'확인 필요':'추정');
  // Keep the card, step buttons and exported video on the same evidence.
  function explain(i,status,detail,tip){
   const row=rows[i];Object.assign(row.check,{status,detail,tip});
   row.detail=detail;row.tip=tip;cues[i]=[status,detail,tip];
  }
  if(approach&&trusted(mid)&&!slow){
   const first=gap(s,mid),last=gap(mid,p);
   const more=last>first*1.28,less=last<first*.72;
   if(first>.32*r&&last>.32*r)explain(0,
    more?'디딤 직전 이동이 커졌어요':less?'디딤 직전 이동이 줄었어요':'두 구간의 이동이 비슷해요',
    '도움닫기 '+span(stride,plant)+' · 후반 머리 이동은 전반의 약 '+(last/first).toFixed(1)+'배',
    less?'공을 기다리며 멈췄다면 출발을 조금 늦추고 마지막 두 발을 이어 보세요.':
    more?'마지막 두 발의 리듬을 유지하며 같은 토스로 세 번 뛰어 보세요.':'마지막 두 발에서 팔을 뒤로 보낸 뒤, 디딤에 맞춰 올려 보세요.');
  }
  if(plant!=null&&!slow){
   const push=before.filter(q=>q.f>=plant&&[6,7].every(j=>trusted(q.p[j])&&trusted(q.p[j-4])));
   const swing=push.find(q=>[6,7].every(j=>q.p[j].y<q.p[j-4].y+.22*r));
   if(swing&&push.length>=3)explain(1,'양손이 어깨까지 올라왔어요',
    '도약 '+span(swing.f,take)+' 전'+(joints.knee?' · 디딤 무릎 '+joints.knee:''),
    '팔을 올린 뒤 멈추는지 보세요. 양팔과 무릎이 함께 펴지도록 맞춰 보세요.');
   else if(joints.knee)explain(1,'디딜 때 무릎이 굽혀졌어요',
    '무릎 내각 '+joints.knee+' · 디딤부터 도약까지 '+span(plant,take),
    '같은 토스에서 발을 디딘 뒤 곧바로 양팔을 올려 보세요. 디딤 시간을 비교하세요.');
  }
  if(!low&&arm){
   const back=arms.filter(q=>q.j===arm.j&&q.f>=take&&q.f<target);
   const up=back.filter(q=>q.w.y<q.s.y).length;
   if(up>=2)explain(3,arm.e.y>arm.s.y+.22*r?'팔꿈치가 어깨 아래에 보여요':'팔꿈치가 어깨 높이 이상이에요',
    '손목이 어깨보다 높은 장면 '+up+'장'+(!slow&&hasHit?' · 타격 후보 '+span(draw,target)+' 전':''),
    '반대 손을 내릴 때 타격 팔이 지체 없이 앞으로 나오는지 비교하세요.');
  }else if(!arm&&joints.turn&&plant!=null){
   explain(3,'디딤 전 몸통의 방향 변화',joints.turn+' · 깊이 추정',
    '팔 각도는 불분명해요. 반대 손이 내려갈 때 어깨가 함께 돌아가는지 보세요.');
  }
  if(hasHit&&!slow){
   const gapText='도약 '+span(take,hit)+' 뒤 · '+(enough?'골반 정점과 '+Math.abs(delta).toFixed(2)+'초 차이':source+' 기준');
   if(!early&&!late){
    const point=P(a,hit)[0],face=head(hit);
    const closeToFace=trusted(point)&&trusted(face)&&point.y<face.y&&face.y-point.y<1.45*r;
    explain(4,closeToFace?'공이 얼굴 가까이 내려왔어요':enough?'골반이 높을 때 공이 꺾였어요':'공격 순간을 좁혔어요',
     gapText,closeToFace?'같은 토스에서 팔을 조금 일찍 뻗어 보세요. 공이 더 높을 때 만나는지 비교하세요.':
      enough?'지금의 도약 리듬을 유지하고, 손과 공이 가장 가까운 장면을 비교하세요.':
      '공이 꺾이기 직전부터 한 장씩 넘겨 손이 공을 향해 뻗는지 보세요.');
    if(closeToFace)weights[4]=2;
   }
  }
  if(!moves&&!outside&&!slow&&!floor&&both&&drift!=null){
   const quiet=Math.abs(drift)<.22;
   explain(5,quiet?'착지 뒤 좌우 이동이 작아요':'착지 뒤에도 골반이 움직여요',
    '착지 직후 골반 이동은 몸통 길이의 약 '+Math.abs(drift).toFixed(1)+'배 · 화면 기준',
    quiet?'이 균형을 유지하며 다음 준비 자세로 이어 보세요.':'다음 동작이 없다면 착지한 자리에서 한 박자 멈추는 연습을 해 보세요.');
  }
  if(slow)explain(2,'영상 재생 속도 확인이 필요해요','영상 속 도약부터 착지까지 '+span(take,land)+' · 실제 체공시간 보류',
   '원래 촬영 속도로 불러오면 체공시간을 비교할 수 있어요.');
  const focus=[5,4,3,2,1,0].find(i=>weights[i]>0&&weights[i]===Math.max(...weights))??(slow?2:enough?4:wrist&&!hasHit?4:faster?0:joints.knee?1:arm?3:2);
  const intervals=[[slow?'영상 구간':floor?'상승 구간':'체공 추정',span(take,land)]];
  if(hasHit&&!slow)intervals.push(['도약 → 타격 후보',span(take,hit)],['타격 후보 → 착지',span(hit,land)]);
  return {frames,rows,checks:rows.map(q=>q.check),joints,cues,focus,intervals,hasHit,hitTitle,target,peak,floor,slow,
   evidence:(slow?'실제 시간 보류 · ':'')+source+' 기준 · 손 접촉 미확인',action:weights[focus]>0?'다음 연습에서 바꿔 볼 점':'다음 연습에서 확인할 점'};
 }
 // If tracking started late, inspect a wider crop around the last
 // consistent torso. Stop at ambiguous crossings instead of claiming limbs.
 async function reconnect(a,meta,at,target,frames,crop,seek,spots={}){
  if(meta.frames>=a.n*.52||a.n>12*a.data.fps||!target)return;
  const W=a.v.videoWidth,H=a.v.videoHeight,r=target.radius;
  for(const dir of [-1,1]){
   let prev=target,last=at,dx=0,dy=0;
   for(let f=at+dir;f>=0&&f<a.n;f+=dir){
    const dt=Math.abs(sec(a,f)-sec(a,last));
    const guide=spots?.[f];
    if(dt>.46&&(!guide||guide.h||dt>.75||gap(prev,guide)>2.1*r))break;
    const old=P(a,f),p=pair(old,8),c=pair(old,2);
    if(p&&c&&valid(old[1])&&!a.data.zones?.[f]){
     prev={x:(p.x+c.x)/2,y:(p.y+c.y)/2,radius:prev.radius};last=f;continue;
    }
    const u=prev.radius,anchor={x:prev.x+dx*dt,y:prev.y+dy*dt};
    if(guide&&gap(anchor,guide)<1.65*u){
     anchor.x=(anchor.x+guide.x)/2;anchor.y=(anchor.y+guide.y)/2;
    }
    // At low frame rates a fast approach may span over a torso per frame.
    const cost=q=>Math.min(gap(q,anchor),gap(q,prev)+.29*u)/u+.65*Math.abs(Math.log(q.radius/u));
    await seek(f);
    const poses=[...(frames[f]||[]),...crop(anchor.x,anchor.y,Math.min(Math.max(W,H),u*10.3)),...crop(anchor.x,anchor.y+.45*u,u*7.35),...crop(anchor.x,anchor.y,u*9.3,{half:u*1.72})]
     .filter(q=>q.points[1]&&hip(q.points)&&hip(q.points).y-q.points[1].y>q.radius*1.08&&
      q.radius>=Math.max(r*.64,.62*u)&&q.radius<Math.min(2.25*r,1.64*u)&&cost(q)<Math.min(2.65,.76+17*dt))
     .sort((a,b)=>cost(a)-cost(b));
    const q=poses[0];
    if(!q||poses.some(w=>gap(q,w)>u&&cost(w)-cost(q)<.24))continue;
    dx=.5*dx+.5*(q.x-prev.x)/Math.max(dt,.01);dy=.5*dy+.5*(q.y-prev.y)/Math.max(dt,.01);
    prev={...q,radius:.55*q.radius+.45*u};last=f;
    const out=a.data.points[f]??={};
    for(let j=1;j<=13;j++){
     if(trusted(out[j]))continue;
     const v=q.points[j];if(!v)continue;
     const agree=poses.some(w=>w!==q&&w.points[j]&&gap(w.points[j],v)<.45*u);
     out[j]={...v,h:v.h||!agree};
    }
   }
  }
  meta.frames=Object.values(a.data.points).filter(q=>q[1]&&!q[1].filled).length;
 }
 return {find,candidate,finish,review,reconnect};
})();
