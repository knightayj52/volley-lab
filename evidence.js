'use strict';
const Evidence=(()=>{
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
 const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 async function samples(a,frames,seek,image,check,progress,tiles){
  const [,plant,take,,hit,land]=frames,r=a.data.auto.scale;
  if(!r||take==null||land==null||plant==null)return {};
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver,PoseLandmarker}=await import(base+'/vision_bundle.mjs');
  const engine=await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base+'/wasm'),{
   baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',delegate:'CPU'},
   runningMode:'IMAGE',numPoses:3,minPoseDetectionConfidence:.34,minPosePresenceConfidence:.4});
  const tile=document.createElement('canvas');tile.width=tile.height=384;
  const ctx=tile.getContext('2d',{willReadFrequently:true}),raw={};
  const wanted=new Set();
  for(const [mid,span] of [[plant,2],[take,2],[hit,3],[land,1]])if(mid!=null)
   for(let i=Math.max(0,mid-span);i<=Math.min(a.n-1,mid+span);i++)wanted.add(i);
  try{
   for(const f of [...wanted].sort((a,b)=>a-b)){
    check();const p=P(a,f),head=p[1],pel=hip(p);if(!head||!pel)continue;
    await seek(f);check();const src=image(),rows=raw[f]=[];
    if(tiles&&hit!=null&&Math.abs(f-hit)<=3)tiles[f]=Contact.capture(src,head,r);
    const center=midpoint(head,pel);
    for(const [zoom,offset,mirror,trim] of [[10.5,.65,0,0],[8.8,.4,1,0],[9.5,.5,0,2.1]]){
     const size=r*zoom,left=center.x-size/2,top=center.y+offset*r-size/2;
     ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#333';ctx.fillRect(0,0,384,384);
     if(mirror)ctx.setTransform(-1,0,0,1,384,0);
     ctx.drawImage(src,left,top,size,size,0,0,384,384);
     if(trim){const w=192-384*trim/zoom;ctx.fillRect(0,0,w,384);ctx.fillRect(384-w,0,w,384)}
     const det=engine.detect(tile);
     let best,score=Infinity;
     for(let j=0;j<det.landmarks.length;j++){
      const q={};
      for(let [i,k] of [0,11,12,13,14,15,16,23,24,25,26,27,28,19,20].entries()){
       if(mirror&&i)k+=k%2?1:-1;
       const u=det.landmarks[j][k];if(!u)continue;
       const x=left+(mirror?1-u.x:u.x)*size,y=top+u.y*size,v=det.worldLandmarks[j]?.[k];
       if(x<0||y<0||x>=a.v.videoWidth||y>=a.v.videoHeight)continue;
       q[i+1]={x:+x.toFixed(1),y:+y.toFixed(1),c:Math.min(u.visibility??1,u.presence??1),world:v&&[mirror?-v.x:v.x,v.y,v.z]};
      }
      if(!q[1]||!q[2]||!q[3]||!q[8]||!q[9])continue;
      const h=midpoint(q[8],q[9]),ch=midpoint(q[2],q[3]),diff=dist(h,pel)+dist(q[1],head);
      if(dist(h,pel)>.68*r||dist(q[1],head)>.7*r||diff>r||diff>=score||dist(h,ch)<.73*r||
       p[2]&&p[3]&&dist(ch,midpoint(p[2],p[3]))>.65*r)continue;
      best=q;score=diff;
     }
     if(best)rows.push(best);
    }
    progress(Object.keys(raw).length/wanted.size);
   }
   return raw;
  }finally{engine.close()}
 }
 // A second view here means another crop of the SAME image, never a second camera.
 const visible=p=>p&&p.c>=.68;
 const deg=180/Math.PI;
 const wrap=x=>(x+540)%360-180;
 function limb(p,j,r){
  const u=p[j-2],v=p[j],w=p[j+2];
  if(![u,v,w].every(visible))return;
  const l=dist(u,v),m=dist(v,w);
  if(Math.min(l,m)<r*(j<8?.4:.51)||Math.max(l,m)>2.45*r||Math.max(l/m,m/l)>2.3)return;
  const angle=Math.abs(wrap((Math.atan2(u.y-v.y,u.x-v.x)-Math.atan2(w.y-v.y,w.x-v.x))*deg));
  if(angle<28)return;
  return {angle,u,v,w};
 }
 function joint(raw,f,j,r,ball){
  const read=t=>(raw[t]||[]).map(p=>limb(p,j,r)).filter(Boolean);
  const same=(a,b,s)=>['u','v','w'].every(k=>dist(a[k],b[k])<=r*s);
  const adjacent=[...read(f-1),...read(f+1)];
  const options=read(f).map(a=>{
   const agreeing=read(f).filter(b=>same(a,b,.34)&&Math.abs(a.angle-b.angle)<15);
   if(agreeing.length<2||!adjacent.some(b=>same(a,b,j<8?1.25:.7)&&Math.abs(a.angle-b.angle)<28))return;
   if(j<8&&(!ball||dist(a.w,ball)>1.05*r||a.w.y>=a.u.y))return;
   return [j,Math.round(med(agreeing.map(q=>q.angle))/5)*5,agreeing.length];
  }).filter(Boolean);
  return options.sort((a,b)=>b[2]-a[2])[0];
 }
 function axis(raw,f,i){
  const read=t=>(raw[t]||[]).flatMap(p=>{
   const u=p[i],v=p[i+1];if(!visible(u)||!visible(v)||!u.world||!v.world)return [];
   const x=u.world[0]-v.world[0],z=u.world[2]-v.world[2];
   return Math.hypot(x,z)>(i===2?.17:.1)?[Math.atan2(z,x)*deg]:[];
  });
  // Compare directions on the circle. Each frame contributes at most
  // one vote, regardless of how many crops survived on that frame.
  const group=t=>{
   const vals=read(t);
   const c=vals.map(a=>vals.filter(b=>Math.abs(wrap(a-b))<=16).map(b=>a+wrap(b-a)))
    .sort((a,b)=>b.length-a.length)[0];
   if(c&&c.length>=2)return c.reduce((s,x)=>s+x,0)/c.length;
   if(vals.length===1)return vals[0];
  };
  const center=group(f);
  if(!Number.isFinite(center))return;
  const near=[group(f-1),group(f+1)].filter(Number.isFinite)
   .map(v=>wrap(v-center)).filter(d=>Math.abs(d)<=20);
  if(!near.length)return;
  if(read(f).length===1&&near.length<2){
   // Missing a neighbour: require the second ring on both sides to agree.
   const outer=[group(f-2),group(f+2)].map(x=>wrap(x-center));
   if(!outer.every(d=>Math.abs(d)<=18))return;
   near.push(...outer);
  }
  return center+near.reduce((s,x)=>s+x,0)/(2+near.length);
 }
 // Only bridge one missing frame immediately after a measured direction change.
 // Require motion against BOTH neighbours, limited to the outgoing corridor.
 async function bridge(a,f,seek,image){
  const r=a.data.auto.scale,pt=t=>P(a,t)[0],face=P(a,f)[1];
  const [u,v,w]=[pt(f-1),pt(f+1),pt(f+2)];
  if(!face||pt(f)||![u,v,w].every(p=>p&&!p.h)||dist(u,v)>r*4||dist(v,w)<r*.28)return;
  const mid=midpoint(u,v),back={x:v.x*2-w.x,y:v.y*2-w.y};
  if(dist(mid,back)>1.4*r)return;
  const center=midpoint(mid,back),size=Math.ceil(2.5*r),left=Math.round(center.x-size/2),top=Math.round(center.y-size/2);
  const tile=document.createElement('canvas');tile.width=tile.height=size;
  const ctx=tile.getContext('2d',{willReadFrequently:true}),samples=[];
  for(let t=f-1;t<=f+1;t++){
   await seek(t);ctx.drawImage(image(),left,top,size,size,0,0,size,size);samples.push(ctx.getImageData(0,0,size,size).data);
  }
  const [before,now,after]=samples;let xx=0,yy=0,n=0;
  for(let i=0;i<size*size;i++){
   const x=left+i%size,y=top+Math.floor(i/size),p={x,y};
   if(dist(p,center)>r*.61||dist(p,face)<.69*r)continue;
   const k=4*i,diff=b=>Math.abs(now[k]-b[k])+Math.abs(now[k+1]-b[k+1])+Math.abs(now[k+2]-b[k+2]);
   const weight=Math.max(0,Math.min(320,diff(before),diff(after))-80);
   xx+=x*weight;yy+=y*weight;n+=weight;
  }
  if(n<r*r*6)return;
  const p={x:Math.round(xx/n),y:Math.round(yy/n),h:true,a:true,filled:true};
  if(dist(p,face)<.78*r||dist(p,back)>r*.82||dist(p,v)>2*r||dist(p,u)>2*r||p.x<0||p.y<0||p.x>=a.v.videoWidth||p.y>=a.v.videoHeight)return;
  return p;
 }
 function assess(a,frames,raw,strike){
  const [,plant,take,,hit,land]=frames,r=a.data.auto.scale,k=a.data.hand;
  const legs=f=>[10,11].map(j=>joint(raw,f,j,r)).filter(Boolean);
  const proof={frames:frames.slice(),hand:k,knees:legs(plant),landing:legs(land)};
  if(hit==null)return proof;
  const b=P(a,hit)[0];
  if(strike)proof.strike=strike;
  if(b&&(!b.h||b.filled&&strike?.hand)){
   // A non-imputed first pass can corroborate a crop. Never count a fitted wrist.
   const arm={};
   for(const i of [k-4,k-2,k]){
    const p=P(a,hit)[i];if(p&&!p.h&&!p.fit&&!p.filled)arm[i]={...p,c:1};
   }
   proof.elbow=joint({...raw,[hit]:[...(raw[hit]||[]),arm]},hit,k-2,r,b);
  }
  const yaw=[2,8].map(i=>{
   const d=wrap(axis(raw,hit,i)-axis(raw,take,i));
   if(Math.abs(d)<=105)return Math.round(d/5)*5;
  });
  if(yaw.every(Number.isFinite)&&Math.abs(yaw[0]-yaw[1])<=65)proof.yaw=yaw;
  return proof;
 }
 async function refine(a,seek,image,check,progress){
  const v=attackReview(a);if(!v?.cues||v.frames[1]==null)return;
  const m=a.data.auto,f=v.frames[4];
  if(f!=null&&m.turn&&f+3<a.n){
   const p=await bridge(a,f+1,seek,image);
   check();if(p){(a.data.points[f+1]??={})[0]=p;m.filled=(m.filled||0)+1}
  }
  const tiles={},raw=await samples(a,v.frames,seek,image,check,progress,tiles);
  check();
  const strike=Contact.inspect(a,v.frames,raw,tiles),frames=v.frames.slice();
  if(strike)frames[4]=strike.hit;
  const proof=assess(a,frames,raw,strike);
  // Commit timing and evidence together, and only on the automatic draft.
  if(strike&&strike.hit!==f){
   if(a.data.marks[4]===f)a.data.marks[4]=strike.hit;
   if(m.proxy?.hit===f)m.proxy.hit=strike.hit;
   if(m.bend===f)m.bend=strike.hit;
   if(m.descent===f)m.descent=strike.hit;
  }
  m.proof=proof;
 }
 function valid(z,n){
  const row=(a,j)=>Array.isArray(a)&&a.length===3&&j.includes(a[0])&&Number.isInteger(a[1])&&a[1]>=25&&a[1]<=180&&[2,3,4].includes(a[2]);
  return z&&[6,7].includes(z.hand)&&Array.isArray(z.frames)&&z.frames.length===6&&
   z.frames.every(f=>f===null||Number.isInteger(f)&&f>=0&&f<n)&&
   [z.knees,z.landing].every(x=>Array.isArray(x)&&x.length<=2&&x.every(a=>row(a,[10,11])))&&
   (z.strike==null||validStrike(z.strike,z.frames,n))&&
   (!z.elbow||row(z.elbow,[z.hand-2]))&&(!z.yaw||Array.isArray(z.yaw)&&z.yaw.length===2&&z.yaw.every(v=>Number.isInteger(v)&&Math.abs(v)<=105));
 }
 function validStrike(q,frames,n){
  const b=q.band;
  return typeof q.hand==='boolean'&&Number.isInteger(q.hit)&&q.hit===frames[4]&&
   Number.isInteger(q.other)&&Math.abs(q.hit-q.other)===1&&q.other>=0&&q.other<n&&
   (b==null||Array.isArray(b)&&b.length===2&&b.every(i=>Number.isInteger(i)&&i>=30&&i<=180)&&b[1]>b[0]&&b[1]-b[0]<=30);
 }
 function describe(a,v){
  const z=a.data.auto.proof;
  if(!v?.cues||!valid(z,a.n)||z.hand!==a.data.hand||!v.frames.every((f,i)=>f===z.frames[i]))return v;
  const [,plant,take,,hit]=v.frames;
  const line=(i,status,detail,tip)=>{
   const row=v.rows[i];Object.assign(row.check,{status,detail,tip});
   row.detail=detail;row.tip=tip;v.cues[i]=[status,detail,tip];
  };
  const format=legs=>legs.map(([j,d])=>(j===10?'왼쪽 ':'오른쪽 ')+d+'°').join(' · ');
  const notes=v.proofNotes=[];
  if(z.knees.length){
   v.joints.knee=format(z.knees);v.joints.kneeNote='화면 내각 · 확대 대조';
   const gap=z.knees.length===2&&Math.abs(z.knees[0][1]-z.knees[1][1])>=20;
   const more=z.knees.every(q=>q[1]>=150);
   line(1,gap?'두 무릎이 다르게 보여요':more?'디딜 때 다리가 곧게 보여요':'디딤에서 무릎이 굽혀져요',
    format(z.knees)+' · 도약까지 '+(sec(a,take)-sec(a,plant)).toFixed(2)+'초',
    gap?'두 발이 닿는 순서를 보세요. 각도 차이는 촬영 방향이나 발을 딛는 순서 때문에 생길 수 있어요.':
    more?'짧은 도움닫기로 마지막 두 발을 디딜 때 엉덩이가 살짝 내려갔다 올라오는지 확인하세요.':
    '마지막 발을 디딘 뒤 멈추지 않고 팔이 올라갈 때 다리도 함께 펴지는지 보세요.');
   notes.push('디딤 무릎 약 '+format(z.knees)+' · 2D');
  }
  if(!v.floor&&z.landing.length)notes.push('착지 첫 장면의 무릎 약 '+format(z.landing)+' · 2D');
  if(v.joints.turn&&!z.yaw&&v.cues[3]?.[0].includes('디딤 전'))line(3,'팔 당기기 구간을 비교하세요','몸통 회전량 판정 보류','도약 후 앞손이 내려갈 때 치는 팔이 앞으로 이어지는지 보세요.');
  delete v.joints.turn;
  if(z.yaw){
   const [s,p]=z.yaw.map(Math.abs),diff=Math.abs(s-p);
   v.joints.turnPhase='도약 → 타격 후보';v.joints.turn='어깨 약 '+s+'° · 골반 약 '+p+'°';
   const fact='도약부터 타격 후보까지 어깨 '+s+'° · 골반 '+p+'°';
   notes.push(fact+' · 깊이 추정');
   if(v.frames[3]!=null)line(3,diff<15?'몸통 두 곳의 변화량이 비슷해요':s>p?'어깨 방향이 더 많이 바뀌어요':'골반 방향이 더 많이 바뀌어요',
    '어깨 약 '+s+'° · 골반 약 '+p+'° · 깊이 추정',
    diff<15?'도약부터 타격까지 천천히 보세요. 앞손이 내려갈 때 치는 쪽 어깨가 앞으로 오는지 확인하세요.':
    s>p?'공 없이 천천히 따라 하며 팔만 먼저 나가는지, 몸통과 함께 나가는지 비교하세요.':
    '제자리 스윙으로 앞손을 내리며 치는 쪽 어깨가 앞으로 이어지는지 확인하세요.');
  }else if(v.hasHit)notes.push('어깨와 골반 회전은 두 장면의 깊이가 불분명해 비교를 보류했어요.');
  if(v.hasHit){
   const wrist=P(a,hit)[z.hand],ball=P(a,hit)[0],next=P(a,hit+1)[0];
   const time=f=>sec(a,f).toFixed(2);
   const q=z.strike,band=q?.band;
   const span=q?time(Math.min(hit,q.other))+'~'+time(Math.max(hit,q.other))+'초':time(Math.max(take,hit-1))+'~'+time(Math.min(v.frames[5],hit+1))+'초';
   const key=z.elbow&&(q?.hand||wrist&&!wrist.h&&ball&&!ball.h&&dist(wrist,ball)<=a.data.auto.scale*1.05);
   const source=q?.hand?'손끝과 공 근접'+(ball?.filled?' · 공 위치 추정':''):key?'손목과 공이 근접':q?'공 진입·이탈 경로 대조':a.data.auto.turn||a.data.auto.proxy?'공 경로 기준':'접촉 미확인';
   notes.push('타격 확인 구간 '+span+' · '+source+(next?.filled?' · 다음 공 위치는 추정':''));
   v.window=[Math.max(take,hit-1),hit,Math.min(v.frames[5],hit+1)];
   if(q)v.contactRange=span+' · '+source;
   if(key){
    const angle=z.elbow[1];
    v.joints.elbow='약 '+angle+'°';v.joints.fit=false;
    line(4,angle<150?'팔을 굽힌 채 공에 가까워져요':'팔이 길게 뻗어 보여요',
     '팔꿈치 약 '+angle+'° · '+span,
     angle<150?'같은 토스에서 팔을 조금 일찍 뻗어 보세요. 전후 한 장씩 넘겨 공이 더 높을 때 만나는지 보세요.':
     '지금의 뻗는 동작을 유지하고 공이 방향을 바꾸는 순간과 가장 가까운 장면을 비교하세요.');
   }else if(band){
    const range=band.join('–')+'°';
    v.joints.elbow=range;v.joints.fit=true;
    notes.push('공격자 어깨와 움직이는 팔 윤곽을 대조한 화면 각도예요. 가려진 팔은 점선으로 표시해요.');
    line(4,band[0]>=155?'타격 팔이 길게 뻗어 보여요':'팔꿈치가 펴지는 구간을 보세요',
     '팔꿈치 '+range+' · 윤곽 추정',
     band[0]>=155?'팔을 더 펴려 하기보다, 공이 꺾일 때까지 지금처럼 높은 위치에서 손을 뻗는지 보세요.':
      '한 장 전부터 손이 공 쪽으로 올라가는지 보세요. 가림이 있어 실제 굽힘은 단정하기 어려워요.');
   }else{
    delete v.joints.elbow;delete v.joints.fit;
    notes.push('타격 팔꿈치는 확대 결과가 충분히 일치하지 않아 각도를 표시하지 않아요.');
    if(v.cues[4][0].includes('얼굴')||v.slow)line(4,'손과 공의 접촉을 확인해 보세요',span+' · '+source,
     '공이 꺾이기 한 장 전부터 손을 보세요. 팔이 가려지면 치는 팔 쪽에서 한 번 더 찍어 비교하세요.');
   }
  }
  return v;
 }
 return {samples,assess,refine,valid,describe};
})();
