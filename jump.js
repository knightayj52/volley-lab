'use strict';
// Rescan the player beneath a short ball turn. This pass is optional and
// cannot promote an unrelated jump, a ball-only track or a single pose.
const Jump=(()=>{
 const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const median=xs=>xs.filter(Number.isFinite).sort((a,b)=>a-b)[Math.floor(xs.filter(Number.isFinite).length/2)];
 async function scan(a,meta,r,crop,seek,progress,body=null){
  const hit=body?.f??meta.bend,ball=P(a,hit)[0],fps=a.data.fps;
  if(!body&&(!ball||M(a)[4]!=null)||!(r>=8)||!(fps>=8&&fps<=120))return;
  const cx=body?.x??ball.x,cy=body?body.y+2*r:ball.y+3.6*r;
  const lo=frame(a,Math.max(0,sec(a,hit)-.72)),hi=frame(a,sec(a,hit)+.615);
  const rows={};
  for(let f=lo;f<=hi;f++){
   await seek(f);
   rows[f]=[[10.3,0],[7.7,1.8],[8.3,1.38]].map(([l,t])=>crop(cx,cy,l*r,t?{half:r*t}:false,true));
   progress((f-lo+1)/(hi-lo+1));
  }
  // A crop centred on the turn loses a travelling athlete at the edges.
  // Add a player-centred view, but use it only as corroboration for the
  // tracked torso. Never accept the nearest arm in isolation.
  const result=resolve(a,meta,r,rows,body);
  if(result)return result;
  if(!body&&fps<24){
   for(let f=lo;f<=hi;f++){
    const p=P(a,f),h=hip(p),zone=a.data.zones?.[f];
    const x=h?.x??zone?.x??cx,y=h?.y??zone?.y??cy;
    if(Math.abs(x-cx)>5*r)continue;
    await seek(f);
    rows[f].push(crop(x,y,8.9*r,false,true),crop(x,y,7.8*r,{half:2.3*r},true));
   }
   return resolve(a,meta,r,rows,body);
  }
 }
 function resolve(a,meta,r,rows,body=null){
  const hit=body?.f??meta.bend,ball=P(a,hit)[0],fps=a.data.fps;
  if(!body&&!ball)return;
  const candidates={};
  for(const [key,lists] of Object.entries(rows)){
   const f=+key,p=P(a,f);
   const poses=lists.flat();
   if(trusted(p[1])&&trusted(hip(p))&&!a.data.zones?.[f])poses.push({points:p,original:true});
   candidates[f]=[];
   for(const pose of poses){
    const q=pose.points,head=q[1],h=hip(q);
    if(!head||!h||h.y-head.y<r*1.32||h.y-head.y>r*3.5)continue;
    const ankles=[q[12],q[13]].filter(v=>v&&v.y>h.y+.78*r&&v.y<h.y+3.7*r);
    if(!ankles.length)continue;
    const ankle=Math.max(...ankles.map(v=>v.y));
    const foot=Math.max(ankle,...[14,15,16,17].map(j=>trusted(q[j])?q[j].y:null).filter(y=>y>ankle&&y<ankle+.88*r));
    const height=ankle-head.y;
    if(height<3.4*r||height>6.9*r)continue;
    candidates[f].push({f,q,head,h,ankle,foot,height,original:pose.original});
   }
  }
  // Seek the overhead pose first, then follow the same torso both ways.
  const loss=p=>gap(p.head,body||{x:ball.x,y:ball.y+r*1.58})/r+.33*Math.abs(p.height/r-5);
  const seed=candidates[hit]?.filter(p=>body||p.head.y>ball.y+.63*r&&p.head.y<ball.y+3.25*r).sort((u,v)=>loss(u)-loss(v))[0];
  if(!seed||loss(seed)>1.9)return;
  const track={[hit]:seed};
  for(const dir of [-1,1]){
   let prev=seed,dx=0,dy=0;
   for(let f=hit+dir;candidates[f];f+=dir){
    const t=Math.abs(f-prev.f);
    if(t>Math.ceil(fps*.16))break;
    let best,min=Infinity;
    for(const q of candidates[f]){
     const d=gap(q.h,{x:prev.h.x+dx*t,y:prev.h.y+dy*t})/r;
     const dh=gap(q.head,{x:prev.head.x+dx*t,y:prev.head.y+dy*t})/r;
     if(d>1.04*Math.sqrt(t)||dh>1.24*Math.sqrt(t))continue;
     const v=d+dh*.65+.48*Math.abs(q.height-seed.height)/r+.29*Math.abs(q.ankle-prev.ankle)/r+
      .4*Math.abs((q.h.y-q.head.y)-(seed.h.y-seed.head.y))/r+(q.original?.09:0);
     if(v<min){best=q;min=v}
    }
    if(!best)continue;
    dx=.55*dx+.45*(best.h.x-prev.h.x)/t;dy=.55*dy+.45*(best.h.y-prev.h.y)/t;
    track[f]=prev=best;
   }
  }
  const series=Object.values(track);
  const band=(lo,hi)=>series.filter(p=>sec(a,p.f)-sec(a,hit)>=lo&&sec(a,p.f)-sec(a,hit)<=hi);
  const before=band(-.51,-.32),after=band(.32,.52),mid=band(-.10,.10);
  if([before,after,mid].some(group=>group.length<Math.max(2,Math.floor(fps*.095))||sec(a,group.at(-1).f)-sec(a,group[0].f)<.045))return;
  // Anchor to the original selection. During a crossing, agreement in the
  // approach is more useful than the original (possibly switched) landing.
  const matched=series.filter(p=>{
   const q=P(a,p.f),v=hip(q);
   return trusted(q[1])&&trusted(v)&&gap(p.head,q[1])<.69*r&&gap(p.h,v)<.95*r;
  });
  if(matched.length<Math.max(3,fps*.19)||!matched.some(p=>p.f<=hit))return;
  if(body&&(!series.some(p=>Math.abs(p.f-hit)<.22*fps&&[6,7].some(j=>trusted(p.q[j])&&p.q[j].y<p.head.y+.35*r))))return;
  const foot=v=>median(v.map(p=>p.ankle)),pelvis=v=>median(v.map(p=>p.h.y));
  const left=foot(before),right=foot(after),up=pelvis(mid),sole=foot(mid);
  if(Math.min(left,right)-sole<.43*r||Math.min(pelvis(before),pelvis(after))-up<.52*r||Math.abs(left-right)>1.35*r)return;
  // Visible toes still at ground level contradict an apparent ankle lift.
  const shoe=group=>median(group.map(p=>p.foot));
  if(Math.min(shoe(before),shoe(after))-shoe(mid)<.20*r)return;
  const peak=mid.slice().sort((x,y)=>x.h.y-y.h.y)[0].f;
  const edge=(dir,base)=>{
   const limit=dir<0?.28:.19;
   for(let i=1;i<=fps*.48;i++){
    const p=track[hit+i*dir],next=track[hit+(i+1)*dir];
    if(!p||!next||p.ankle<base-limit*r||next.ankle<base-.39*r||p.h.y<up+.39*r)continue;
    // Require the foot to approach ground level, not an isolated bbox jump.
    if(dir<0&&p.head.y<median(before.map(v=>v.head.y))-.98*r&&p.ankle<base-.15*r)continue;
    return dir<0?p.f+1:p.f;
   }
  };
  const lift=edge(-1,left);
  let land=edge(1,right);
  // Sparse video often misses the first toe contact. A single bad next
  // ankle used to delay the landing until the player had stood up again.
  // Check both sides of the edge with an independent local floor estimate.
  if(fps<24){
   const ground=median(after.map(p=>p.ankle));
   const returning=series.find((p,i)=>{
    if(p.f<=hit+1||p.f>=land||p.h.y<up+.50*r||p.ankle<ground-.30*r)return false;
    const prev=series[i-1],next=series.slice(i+1,i+4);
    return prev&&prev.f===p.f-1&&p.ankle-prev.ankle>.10*r&&
     prev.ankle<ground-.32*r&&next.filter(q=>q.ankle>=ground-.35*r).length>=2&&
     median(next.map(q=>q.h.y))>=p.h.y-.15*r;
   });
   if(returning&&land!=null&&sec(a,land)-sec(a,returning.f)<.25)land=returning.f;
  }
  // When ankles are obscured and the estimated floor moved up abruptly,
  // wait for the head to return to the pre-jump band. Mark this as indirect.
  let indirect=false;
  if(body&&land!=null&&left-right>.65*r&&!trusted(track[land]?.q[12])&&!trusted(track[land]?.q[13])){
   const ref=median(before.map(q=>q.head.y)),top=median(mid.map(q=>q.head.y));
   const back=series.find(q=>q.f>=land&&q.head.y>=ref-.32*(ref-top));
   if(back&&sec(a,back.f)-sec(a,land)<.2){land=back.f;indirect=true}
  }
  const baseline=median(before.map(q=>q.head.y)),top=median(mid.map(q=>q.head.y));
  if(baseline-top<.46*r)return;
  let take=series.find(q=>q.f>=lift&&q.f<hit&&q.head.y<=baseline-.40*(baseline-top)&&
   q.ankle<left-.32*r&&track[q.f+1]?.ankle<left-.2*r)?.f;
  // An ankle may rise while the shoe is still rolling onto the toes.
  // With enough temporal resolution keep the last supported frame on
  // the ground if the next sample confirms continuing foot clearance.
  if(fps>=24&&take!=null&&take+2<hit&&track[take+1]&&track[take+2]){
   const a0=track[take],a1=track[take+1],a2=track[take+2];
   const base=median(series.filter(v=>v.f<take&&take-v.f<=.16*fps).map(v=>v.ankle));
   if(a0.ankle>base-.39*r&&a1.ankle<a0.ankle-.09*r&&a2.ankle<=a1.ankle+.05*r&&
     a1.h.y<=a0.h.y&&a0.foot>=shoe(before)-.56*r)take++;
  }
  if(take==null||land==null||peak<take||peak>=land||take>=hit-1||land<=hit+1||land-take<.2*fps||land-take>.95*fps)return;
  if(series.filter(p=>p.f>=take&&p.f<=land).length<.82*(land-take))return;
  const plant=series.filter(p=>p.f<take&&take-p.f<=fps*.32).sort((u,v)=>v.h.y-u.h.y)[0]?.f;
  if(plant==null)return;
  const approach=series.filter(p=>p.f<plant&&plant-p.f<=fps*.68);
  let stride=approach.find(p=>Math.abs(track[plant].head.x-p.head.x)>.45*r)?.f;
  if(stride==null)for(let f=plant-1;f>=Math.max(1,plant-Math.round(1.15*fps));f--){
   const q=P(a,f)[1];
   if(trusted(q)&&Math.abs(q.x-track[plant].head.x)>.9*r&&Math.abs(q.x-track[plant].head.x)<r*4){stride=f;break}
  }
  const outgoing=series.map(p=>p.f).find(f=>f>hit&&P(a,f)[0]);
  const dir=body?Math.sign(seed.head.x-before[0].head.x):Math.sign((P(a,outgoing)[0]?.x??ball.x)-ball.x);
  const draws=[];
  for(const p of series){
   if(p.f<take||p.f>=hit-1||hit-p.f>.27*fps)continue;
   for(const j of [6,7]){
    const [s,e,w]=[p.q[j-4],p.q[j-2],p.q[j]];
    if(![s,e,w].every(trusted)||w.y>s.y-.16*r||gap(e,s)<.35*r||gap(e,w)<.26*r||gap(s,w)>2.2*r)continue;
    const score=-dir*(e.x-p.head.x)/r+(s.y-w.y)/r+.55*Math.abs(e.x-s.x)/r-.75*Math.abs(p.f-(take+hit)/2)/fps;
    draws.push({f:p.f,j,score});
   }
  }
  const arm=draws.filter(q=>q.f>take&&draws.some(p=>p.j===q.j&&Math.abs(q.f-p.f)===1)).sort((a,b)=>b.score-a.score)[0];
  const marks=[stride??null,plant,take,arm?.f??null,body?null:hit,land];
  const side=arm?.j??a.data.hand;
  const fixed={};
  let recovered=0;
  for(const p of series){
   const f=p.f,old=P(a,f),out={};
   if(old[0])out[0]=old[0];
   const agree=candidates[f].filter(u=>!u.original&&gap(u.h,p.h)<.52*r&&gap(u.head,p.head)<.55*r);
   if(a.data.zones?.[f]||!old[1]||gap(old[1],p.head)>.76*r)recovered++;
   for(let j=1;j<=13;j++){
    let v=p.q[j];
    // Prefer a supported limb to a lower-confidence single crop. Reject
    // outliers even when the candidate detector reports high visibility.
    if(j>=4&&j<=7||j>=10){
     const votes=agree.map(u=>u.q[j]).filter(trusted);
     let count=1;
     for(const pt of votes){
      const n=votes.filter(z=>gap(pt,z)<.37*r).length;
      if(n>count){count=n;v=pt}
     }
    }
    if(!v)continue;
    const count=agree.filter(u=>trusted(u.q[j])&&gap(u.q[j],v)<.43*r).length;
    const weak=count<2&&(!trusted(old[j])||gap(old[j],v)>.43*r);
    const joint={...v,h:v.h||weak};
    if(j>=4&&j<=7||j>=10){
     const parent=out[j-2];
     if(!parent||gap(parent,joint)>1.94*r||gap(parent,joint)<.19*r)continue;
     if(parent.h)joint.h=true;
    }
    out[j]=joint;
   }
   // Don't connect a low wrist from a bystander to the ball.
   if(!body&&Math.abs(f-hit)<=.085*fps){
    for(const j of [6,7])if(!out[j]||gap(out[j],ball)>1.28*r||out[j].y>=p.head.y){
     if(j===side||j===side-1&&out[j]?.h){delete out[j];delete out[j-2]}
    }
   }
   fixed[f]=out;
  }
  // Discard the old switched pose when no matching body was found.
  for(let f=plant;f<=land;f++)if(!fixed[f]){
   const b=P(a,f)[0];fixed[f]=b?{0:b}:{};
  }
  // Short dropouts get dotted, unmeasured joints only. Require valid
  // endpoints, continuous identity and a plausible local limb length.
  for(let f=plant+1;f<land;f++){
   const p=fixed[f],prev=fixed[f-1],next=fixed[f+1];
   if(!p?.[1]||!next?.[1]||!prev?.[1]||gap(prev[1],next[1])>1.4*r)continue;
   for(const j of [4,5,6,7,10,11,12,13]){
    if(p[j]||!trusted(prev[j])||!trusted(next[j])||!p[j-2]||
       j<=7&&Math.abs(f-hit)<=.085*fps||gap(prev[j],next[j])>.88*r)continue;
    const pt={x:(prev[j].x+next[j].x)/2,y:(prev[j].y+next[j].y)/2,a:true,h:true,filled:true};
    if(gap(pt,p[j-2])<1.9*r&&gap(pt,p[j-2])>.23*r)p[j]=pt;
   }
  }
  for(const [f,p] of Object.entries(fixed)){
   a.data.points[f]=p;
   if(a.data.zones&&p[1])delete a.data.zones[f];
  }
  // A large discontinuity after the rescan is not a valid hand-off.
  const last=series.at(-1);
  if(last.f>=land&&P(a,last.f+1)[1]&&gap(last.head,P(a,last.f+1)[1])>r*1.9){
   for(let f=last.f+1;f<a.n;f++){
    const b=P(a,f)[0];a.data.points[f]=b?{0:b}:{};
    if(a.data.zones)delete a.data.zones[f];
   }
  }
  if(body){if(indirect)meta.indirect=true;meta.bodyPeak=peak;delete meta.turn;meta.near=false;delete meta.soles}
  else{meta.jump={peak,recovered};meta.turn=true}
  meta.lift=true;meta.jumps=1;
  delete meta.isolated;delete meta.kneeBand;delete a.data.steps;
  a.data.hand=side;
  a.data.marks=marks;
  meta.frames=Object.values(a.data.points).filter(p=>p[1]).length;
  return {marks,arm};
 }
 // All feedback below is relative to this attempt. Lateral travel and timing
 // are screen-space observations, not universal technique targets.
 function review(a,frames){
  const [stride,plant,take,draw,hit,land]=frames,m=a.data.auto;
  const seconds=(l,h)=>(sec(a,h)-sec(a,l)).toFixed(2)+'초';
  const midpoint=f=>hip(P(a,f)),r=m.scale;
  const time=f=>sec(a,f).toFixed(2)+'초';
  const joints=jointReview(a,frames);
  const center=midpoint(take),end=midpoint(land);
  const start=stride==null?null:P(a,stride)[1],foot=P(a,plant)[1];
  const peak=m.jump.peak,offset=Math.round((sec(a,hit)-sec(a,peak))*1000);
  const both=trusted(center)&&trusted(end);
  const across=both?Math.round(end.x-center.x):null;
  const lateral=both&&Math.abs(across)>1.55*r;
  const direction=x=>x>0?'오른쪽':'왼쪽';
  const cues=[],basis=[],strength=[];
  const add=(why,title,fact,tip,weight=0)=>{
   cues.push([title,fact,tip]);basis.push(why);strength.push(weight);
  };
  const from=stride!=null&&start&&foot?Math.round(foot.x-start.x):null;
  if(from!=null&&Math.abs(from)>r*1.4){
   const mid=P(a,frame(a,(sec(a,plant)+sec(a,stride))/2))[1];
   const slow=trusted(mid)&&Math.abs(foot.x-mid.x)<Math.abs(mid.x-start.x)*.63;
   add('머리 중심 이동 구간',slow?'발 디딤 직전에 이동이 줄었어요':'디딤까지 화면 '+direction(from)+'으로 이동했어요',
    '마지막 접근 '+seconds(stride,plant)+' 동안 머리 중심이 약 '+Math.abs(from)+'px 이동했어요.',
    slow?'마지막에 기다리는 걸음이 보이면 출발을 조금 늦춰 같은 토스에서 다시 비교하세요.':'같은 토스로 세 번 반복해 보세요. 마지막 두 발 사이에 멈추는 순간이 생기는지 비교하세요.',slow?3:0);
  }else add('도움닫기 확인 구간',stride==null?'출발 시점은 보이지 않아요':'두 선수가 겹치는 구간을 확인하세요',
   stride==null?'발 디딤 전의 이동 거리는 계산에서 뺐어요.':'디딤 후보까지 '+seconds(stride,plant)+'예요. 화면 좌우 이동만으로 속도를 판단하기 어려워요.',
   '다음에는 옆에서 마지막 두 걸음을 찍어 보세요. 앞사람의 발과 겹치지 않게 담으면 좋아요.');
  const wait=sec(a,take)-sec(a,plant);
  const knee=joints.knee;
  add('도약 전 낮은 골반 위치 · 디딤 추정',knee?'디딜 때 무릎 내각은 '+knee:'디딤에서 도약까지 '+seconds(plant,take),
   knee?'낮은 자세에서 도약까지 '+seconds(plant,take)+' 걸렸어요.':'무릎이 겹쳐 각도는 보류했어요. 골반이 올라오는 구간을 보세요.',
   wait>.21?'디딘 뒤 잠시 기다리는지 확인하세요. 같은 토스에서 마지막 두 발을 한 박자로 연결해 보세요.':'마지막 발을 디딘 위치를 표시하고, 다음 시도에도 무릎을 굽혔다 펴는 리듬을 유지해 보세요.',wait>.21?1:0);
  add('발목 높이 변화와 골반 상승',lateral?'점프 중 옆으로 크게 이동했어요':'도약에서 타격까지 '+seconds(take,hit),
   both?'도약부터 착지까지 골반이 화면 '+direction(across)+'으로 약 '+Math.abs(across)+'px 이동했어요.':'발목과 골반이 함께 올라가는 지점을 도약 후보로 잡았어요.',
   lateral?'착지 후에도 몸이 밀린다면 마지막 보폭을 조금 줄여 보세요. 같은 토스에서 착지 위치를 비교하세요.':
   '도약 위치를 바닥 선으로 기억해 두고, 다음 시도에서도 같은 위치에서 공을 맞힐 수 있는지 보세요.',lateral?4:0);
  const arm=draw==null?null:P(a,draw),k=a.data.hand;
  const reach=arm?.[k-2],shoulder=arm?.[k-4],delta=reach&&shoulder?Math.round(shoulder.y-reach.y):null;
  const low=delta!=null&&delta<-.35*r&&trusted(reach)&&trusted(shoulder);
  add('팔꿈치와 손목의 연속 움직임 · 추정',draw!=null?'팔을 당긴 뒤 '+seconds(draw,hit)+' 후 타격 후보':'팔 당기기 시점은 불확실해요',
   delta!=null&&trusted(reach)&&trusted(shoulder)?'팔꿈치가 화면에서 어깨보다 약 '+Math.abs(delta)+'px '+(delta>0?'높게':'낮게')+' 보여요.':'가려진 팔의 각도는 판단에서 제외했어요.',
   low?'팔이 몸 옆에 남는지 살펴보세요. 반대 손으로 공을 가리키며 팔을 뒤로 준비해 보세요.':'반대 손을 내리는 순간과 타격 팔이 앞으로 나오는 순간을 나란히 확인해 보세요.',low?3:0);
  const late=offset>55,early=offset< -55,dt=Math.abs(offset);
  const ball=P(a,hit)[0],head=P(a,hit)[1];
  const side=head&&ball&&Math.round(ball.x-head.x);
  const pos=side==null?'':Math.abs(side)<r*.4?'공은 머리 중심 위쪽에 보여요.':'공은 머리보다 화면 '+direction(side)+'에 보여요.';
  add('공의 방향 전환 · 손 접촉 미확인',late?'골반 정점 뒤에 공 방향이 바뀌었어요':early?'올라가는 동안 공 방향이 바뀌었어요':'골반 정점 부근에서 공 방향이 바뀌었어요',
   '골반 정점 '+time(peak)+' · 시간차 '+dt+'ms. '+pos,
   late?'같은 토스에서 지금보다 조금 늦게 도약해 보세요. 공이 꺾이는 순간과 골반 정점의 간격이 줄어드는지 확인하세요.':
   early?'같은 토스에서 조금 일찍 도약해 보세요. 공을 향해 올라가는 중에 팔이 급하게 펴지는지 비교하세요.':
   '지금의 도움닫기 리듬을 유지하고, 다음 세 번도 골반이 가장 높을 때 공을 만나는지 비교하세요.',late||early?3:0);
  const follow=midpoint(Math.min(a.n-1,land+Math.round(.16*a.data.fps)));
  const extra=trusted(follow)&&trusted(end)?Math.round(follow.x-end.x):null;
  const drifting=extra!=null&&both&&Math.abs(extra)>.48*r&&across*extra>0;
  add('발목의 바닥 높이 복귀 · 첫 접지 추정',drifting?'착지 뒤에도 같은 방향으로 움직여요':'타격 후보에서 착지까지 '+seconds(hit,land),
   extra==null?'착지 이후 골반이 가려져 균형 판단은 보류했어요.':'착지 직후 골반의 화면상 좌우 이동은 약 '+Math.abs(extra)+'px예요.',
   drifting?'낮은 점프부터 연습하세요. 착지한 뒤 한 발 더 디뎌야 균형이 잡히는지 확인하세요.':'착지 후 무릎과 엉덩이가 함께 굽혀지는지 보세요. 두 발이 겹치면 좌우 차이는 판단하지 마세요.',drifting?3:0);
  const checks=cues.map(([status,detail,tip],i)=>({name:spike[i][0],status,detail,tip}));
  const rows=checks.map((check,i)=>{
   const f=frames[i],range=i===3&&f==null;
   return {name:spike[i][0],check,f:range?take:f,label:range?time(take)+'–'+time(hit):f==null?'미확인':time(f),basis:range?'팔 위치 미확인':basis[i],tip:check.tip,detail:check.detail};
  });
  const intervals=[['체공 추정',seconds(take,land)],['도약 → 타격 후보',seconds(take,hit)],['타격 후보 → 착지',seconds(hit,land)]];
  if(stride!=null)intervals.unshift(['도움닫기 장면 → 착지 후보',seconds(stride,land)]);
  const focus=[2,4,5,3,0,1].find(i=>strength[i]>0&&strength[i]===Math.max(...strength))??4;
  return {rows,checks,intervals,frames,joints,cues,focus};
 }
 return {scan,resolve,review};
})();
