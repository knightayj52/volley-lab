'use strict';
// Input: in-frame coordinates, y down. No claims about depth or actual contact.
const spikeReview = (() => {
  const visible = p => p && !p.h && Number.isFinite(p.x) && Number.isFinite(p.y);
  const best = (arr, score) => arr.reduce((a,b) => !a || score(b)>score(a) ? b:a, null);
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const hipAt = (a,f) => hip(P(a,f));
  const windowFits = (a,start,end) => start!=null && end>start && end-start<=1800 &&
    sec(a,end)>sec(a,start) && sec(a,end)-sec(a,start)<=5;
  const runs = a => {
    const segments=[];
    let last,segment;
    for(const f of Object.keys(a.data.points).map(Number).sort((x,y)=>x-y)){
      const p=P(a,f),h=hip(p);
      if(!visible(h)||!visible(p[12])||!visible(p[13]))continue;
      const t=sec(a,f);
      if(!last || last.f+1!==f || t<=last.t || t-last.t>.1){
        segment=[];segments.push(segment);
      }
      last={f,t,h,p,ankle:Math.max(p[12].y,p[13].y)};
      segment.push(last);
    }
    return segments;
  };
  function jumpCandidates(segment){
    if(segment.length<8)return [];
    const jumps=[];
    // Nearby ground samples either side of a lift, ignoring single-frame peaks.
    const feet=segment.map(q=>q.ankle).sort((a,b)=>a-b);
    const floor=feet[Math.floor(.85*(feet.length-1))];
    const lengths=segment.map(q=>q.ankle-q.h.y).sort((a,b)=>a-b);
    const leg=lengths[Math.floor(lengths.length/2)];
    if(leg<10)return [];
    const limit=floor-Math.max(3,leg*.075);
    for(let i=2;i<segment.length-2;i++){
      if(segment[i].ankle>=limit || segment[i-1].ankle<limit || segment[i-2].ankle<limit)continue;
      let j=i+1;
      while(j<segment.length&&segment[j].ankle<limit)j++;
      if(j>=segment.length-1)break;
      const air=segment.slice(i,j),take=segment[i],land=segment[j];
      const peak=best(air,q=>-q.h.y),duration=land.t-take.t;
      if(air.length<4||duration<.16||duration>1.4||segment[j+1].ankle<limit ||
         Math.min(take.h.y,land.h.y)-peak.h.y<leg*.08)continue;
      const approach=segment.slice(0,i).filter(q=>take.t-q.t<=.48);
      const plant=best(approach,q=>q.h.y);
      const stride=best(segment.slice(0,i).filter(q=>plant.t-q.t>=.08&&plant.t-q.t<.65),
          q=>Math.abs(q.p[12].x-q.p[13].x));
      jumps.push({take,land,air,peak,plant,stride,leg});
      i=j;
    }
    return jumps;
  }
  function all(a){
    const jumps=runs(a).flatMap(jumpCandidates);
    return jumps.map(jump=>{
    const {take,land,plant,stride,leg,air}=jump,k=a.data.hand;
    const raised=air.filter(q=>q.t>take.t&&visible(q.p[k])&&visible(q.p[k-4])&&q.p[k].y<q.p[k-4].y);
    const contact=best(raised.filter(q=>trusted(q.p[0])&&distance(q.p[0],q.p[k])<leg*.4),
        q=>-distance(q.p[0],q.p[k]));
    const hit=contact||best(raised,q=>-q.p[k].y);
    const draw=hit&&best(air.filter(q=>q.t>take.t&&q.t<hit.t&&visible(q.p[k])&&
        visible(q.p[k-2])&&visible(q.p[k-4])&&q.p[k].y<=q.p[k-2].y&&q.p[k-2].y<q.p[k-4].y+leg*.25&&
        parseInt(angle(q.p[k-4],q.p[k-2],q.p[k]))<140),
        q=>-parseInt(angle(q.p[k-4],q.p[k-2],q.p[k])));
    const candidate=[stride,plant,take,draw,hit,land].map(q=>q?.f??null);
    const reasons=['디딤 전 발목 간격 최대','디딤 직전 골반 최저점','두 발목 상승','팔꿈치 굽힘 최대',
      contact?'공과 손목이 가장 가까움':'손목 최고점 · 접촉 확인 필요','발목이 기준선에 복귀'];
    return {candidate,reasons,count:jumps.length,peakTime:jump.peak.t,near:!!contact};
    });
  }
  function suggest(a){
    return best(all(a),q=>-Math.abs(q.peakTime-sec(a,a.f)));
  }
  function merge(existing,candidate){
    const next=candidate.map((f,i)=>existing[i]??f);
    // Reject incompatible guesses, never overwrite the user's timestamps.
    return next.map((f,i)=>{
      if(existing[i]!=null || f==null)return f;
      return existing.some((other,j)=>other!=null&&(j<i?other>=f:j>i&&other<=f))?null:f;
    });
  }
  function metrics(a){
    const [, ,take,draw,hit,land]=M(a),k=a.data.hand,at=P(a,hit),b=calibrated(a);
    const out={elbow:angle(at[k-4],at[k-2],at[k]),duration:span(a,3,4)};
    if(windowFits(a,take,land)){
      const frames=[];
      for(let f=take;f<=land;f++){
        const h=hipAt(a,f);
        if(!visible(h))break;
        frames.push({f,height:b?b.real(h).y:-h.y});
      }
      if(a.data.auto?.lift){
        const robust=[];
        for(let f=take+2;f<=land-2;f++){
          const window=[-2,-1,0,1,2].map(j=>hipAt(a,f+j)).filter(visible);
          if(window.length<4||!visible(hipAt(a,f)))continue;
          robust.push({f,height:-window.map(h=>h.y).sort((u,v)=>u-v)[2]});
        }
        if(robust.length>(land-take)*.65)out.peak=best(robust,q=>q.height).f;
      }else if(frames.length===land-take+1){
        const peak=best(frames,q=>q.height);
        out.peak=peak.f;
        out.rise=Math.round((peak.height-frames[0].height)*(b?100:1))+(b?' cm':' px');
        if(hit!=null&&hit>=take&&hit<=land)out.delay=sec(a,hit)-sec(a,peak.f);
      }
    }
    // Last 100 ms (or the available arm draw if shorter), measured on the image plane.
    if(hit>0){
      let len=0,start=hit;
      const from=draw??take??0, endTime=sec(a,hit);
      for(let f=hit-1;f>=from&&endTime-sec(a,f)<=.100001;f--){
        const p=P(a,f)[k],q=P(a,f+1)[k];
        if(!visible(p)||!visible(q)||sec(a,f+1)<=sec(a,f)){start=hit;break}
        len+=b?distance(b.real(p),b.real(q)):distance(p,q);start=f;
      }
      if(hit-start>=2){
        const dt=endTime-sec(a,start);
        out.speed=(len/dt).toFixed(b?2:0)+(b?' m/s':' px/s');
        out.ms=Math.round(dt*1000);
      }
    }
    return out;
  }
  return {all,suggest,merge,metrics};
})();

let reviewDraft=null;
function renderReview(){
  const show=isAttack(idx)&&!!s.n;
  $('reviewTools').hidden=$('review').hidden=!show;
  reviewDraft=null;$('proposals').hidden=true;
  $('suggest').disabled=busy;
  if(!show)return;
  const info=spikeReview.metrics(s);
  const card=(name,value)=>'<div class="stat"><small>'+name+'</small><b class="value">'+(value??'—')+'</b></div>';
  $('spikeMetrics').innerHTML=card('도약 후 골반 상승폭',info.rise)+
    card('타격 팔꿈치',info.elbow)+card('팔 당김 → 타격',info.duration?info.duration.toFixed(3)+'초':null)+
    card(info.ms?'직전 '+info.ms+' ms 손목 속도':'타격 직전 손목 속도',info.speed);
  $('peak').hidden=info.peak==null;
  $('peak').onclick=()=>{stop();seek(info.peak)};
  let cue=info.delay==null?'도약부터 착지까지 양쪽 고관절이 보여야 정점 시차를 계산합니다.':
    Math.abs(info.delay)<.0005?'타격과 골반 정점이 같은 프레임입니다.':
    '타격이 골반 정점보다 '+Math.abs(info.delay).toFixed(3)+'초 '+(info.delay>0?'늦습니다.':'빠릅니다.');
  if(info.delay!=null)cue+=' 정점과 타격 장면에서 팔이 펴지는 순서를 비교해 보세요.';
  $('timingCue').textContent=cue;
  $('reviewHint').textContent='도움닫기 전부터 착지 뒤까지 관절을 분석한 후 후보를 검토하세요.';
}
$('suggest').onclick=()=>{
  if(busy||cmp()||!isAttack(idx)||!s.n)return;
  stop();const result=spikeReview.suggest(s);
  $('proposals').hidden=true;reviewDraft=null;
  if(!result){
    $('reviewHint').textContent='연속된 고관절과 양쪽 발목에서 도약을 찾지 못했습니다. 가림을 확인하거나 ＋로 직접 지정하세요.';return;
  }
  const next=spikeReview.merge(M(s),result.candidate);
  const additions=next.filter((f,i)=>f!=null&&M(s)[i]==null).length;
  $('reviewHint').textContent='점프 후보 '+result.count+'개 중 현재 시점과 가장 가까운 장면입니다. 기존 시점은 유지합니다.';
  $('proposalList').innerHTML=next.map((f,i)=>'<button data-review="'+i+'" '+(f==null?'disabled':'')+'>'+
      '<span>'+spike[i][0]+' · '+(f==null?'미지정':fmt(sec(s,f)))+'</span><small>'+
      (M(s)[i]!=null?'기존 유지':f==null?'직접 확인 필요':result.reasons[i])+'</small></button>').join('');
  $('accept').disabled=!additions;
  $('accept').textContent=additions?'후보 '+additions+'개 적용':'추가할 시점 없음';
  $('proposals').hidden=false;reviewDraft=next;
};
$('proposalList').onclick=e=>{
  const item=e.target.closest('button');
  if(!item||busy||!reviewDraft)return;
  const f=reviewDraft[Number(item.dataset.review)];
  if(f!=null){stop();seek(f)}
};
$('accept').onclick=()=>{
  if(!reviewDraft||!isAttack(idx)||busy)return;
  stop();checkpoint();s.data.marks=reviewDraft;refresh();
  say('검토한 시점이 적용되었습니다. ＋로 수정하거나 실행 취소할 수 있습니다.');
};
$('dismissReview').onclick=()=>{reviewDraft=null;$('proposals').hidden=true};

// Review anchors stay separate from measured marks, saved metrics and comparisons.
function attackReview(a){
 const r=measuredReview(a);
 if(!r||typeof Kinetics==='undefined'||!a.data.auto.scale)return r;
 const v=Kinetics.review(a,r);
 return typeof Evidence==='undefined'?v:Evidence.describe(a,v);
}
function measuredReview(a){
 const meta=a.data.auto;
 if(!meta||!isAttack(a.i))return;
 const proxy=meta.proxy,marks=M(a),frames=spike.map((_,i)=>marks[i]??null);
 if(proxy)for(const [i,k] of [[2,'take'],[4,'hit'],[5,'land']])frames[i]??=proxy[k]??null;
 const take=frames[2],hit=frames[4],land=frames[5];
 if(take==null||land==null||take>=land)return;
 if(typeof Kinetics==='undefined'&&meta.jump&&meta.turn&&hit===meta.bend&&frames[1]!=null&&take<hit&&hit<land&&meta.jump.peak>=take&&meta.jump.peak<land)
  return Jump.review(a,frames);
 const time=f=>sec(a,f),duration=(l,r)=>l!=null&&r!=null&&l<r?(time(r)-time(l)).toFixed(2)+'초':null;

 const reason=['발목 간격이 큰 도움닫기 장면','디딤 직전 골반이 가장 낮은 장면','두 발목이 올라간 장면','타격 팔꿈치가 가장 굽은 장면',meta.near?'공과 손목이 가까운 장면':'손목이 가장 높은 장면','발목이 기준 높이로 돌아온 장면'];
 if(meta.lift){
  reason[1]='도약 전 골반이 가장 낮은 후보';
  reason[2]='보이는 발목과 골반 상승 · 접지 추정';
  reason[5]='발목 높이 회복 · 첫 접지 추정';
  if(meta.soles){reason[2]='신발 하단이 바닥을 벗어난 첫 후보';reason[5]='신발 하단이 바닥에 닿은 첫 후보'}
  if(meta.turn)reason[4]='공의 방향 변화 · 손 접촉 미확인';
 }
 if(proxy){
  reason[2]=proxy.shoe?'신발 하단이 바닥에서 올라가는 첫 후보':'머리 상승 기준 · 발이 떨어진 순간은 미확인';
  reason[4]='공의 방향 변화 기준 · 손 접촉 미확인';
  reason[5]=proxy.shoe?'신발 하단이 바닥에 돌아온 첫 후보':'머리 하강 기준 · 발이 닿은 순간은 미확인';
 }
 // Find a sustained approach and the final wide step before occlusion.
 const steps=[];
 for(let f=frame(a,Math.max(0,time(take)-1.35));f<take;f++){
  const p=P(a,f),l=p[12],r=p[13],h=p[1];
  if(!trusted(h)||![l,r].every(q=>trusted(q)||q?.agreed&&!q.filled))continue;
  const floor=Math.max(l.y,r.y),height=floor-h.y;
  if(height>10)steps.push({f,x:h.x,floor,height,width:Math.abs(l.x-r.x)/height});
 }
 const median=arr=>arr.sort((x,y)=>x-y)[Math.floor(arr.length/2)];
 const floor=median(steps.map(q=>q.floor)),height=median(steps.map(q=>q.height));
 const stable=steps.filter(q=>Math.abs(q.floor-floor)<height*.12);
 if(frames[1]==null){
  const last=stable.filter(q=>time(take)-time(q.f)<.42&&q.width>.22&&q.f>(frames[0]??-1)).at(-1);
  if(last){frames[1]=last.f;reason[1]='도약 전 두 발이 벌어진 마지막 장면 · 접지 추정'}
 }
 const plant=frames[1];
 if(plant!=null&&marks[0]==null){
  const run=stable.filter(q=>q.f<plant);
  for(const q of run){
   const window=run.filter(p=>p.f>=q.f&&time(p.f)-time(q.f)<=.21);
   const end=window.at(-1),mid=window[Math.floor(window.length/2)];
   if(window.length<4||time(end.f)-time(q.f)<.12||Math.abs(end.x-q.x)<height*.16||
     (mid.x-q.x)*(end.x-mid.x)<=0||Math.abs(mid.x-q.x)<height*.05)continue;
   frames[0]=q.f;reason[0]='이동이 이어지는 첫 구간 · 출발 추정';break;
  }
 }
 const [stride,,,draw]=frames;
 const intervals=[
  [stride!=null&&marks[0]==null?'출발 추정 → 착지 후보':'도움닫기 장면 → 착지 후보',duration(stride,land)],
  [proxy?.shoe?'체공 추정 · 신발 기준':proxy?'상승 → 하강 종료 (추정)':meta.lift?'영상 속 도약 → 착지':'체공시간',duration(take,land)],
  [proxy&&!proxy.shoe?'상승 → 타격 후보':'도약 → 타격 후보',duration(take,hit)],
  [proxy&&!proxy.shoe?'타격 후보 → 하강 종료':'타격 후보 → 착지',duration(hit,land)]
 ].filter(([,v])=>v);
 const notes=spike.map(()=>[]);
 if(stride!=null&&plant!=null)notes[0].push('디딤까지 '+duration(stride,plant)+'.');
 if(plant!=null)notes[1].push((proxy&&!proxy.shoe?'상승':'도약')+'까지 '+duration(plant,take)+'.');
 if(draw!=null&&hit!=null)notes[3].push('타격 후보까지 '+duration(draw,hit)+'.');
 const peak=proxy?.peak??spikeReview.metrics(a).peak;

 if(hit!=null)notes[5].push('타격 후보에서 '+duration(hit,land)+' 뒤입니다.');
 const checks=personalReview(a,frames,peak);
 const joints=jointReview(a,frames);
 if(joints.turn)checks[0].detail+=' 디딤 전 회전 변화량 '+joints.turn+' (모델 깊이 추정).';
 if(joints.knee)checks[1].detail='무릎 '+joints.knee+' ('+joints.kneeNote+'). '+checks[1].detail;
 if(joints.elbow){
  checks[4].detail='팔꿈치 약 '+joints.elbow+(joints.fit?' (공 위치와 팔 윤곽 기반 2D 추정). ':' (2D). ')+checks[4].detail;
  if(joints.fit)checks[4].tip='팔이 펴진 정도는 측면 영상으로 대조하세요. 손목이 가려져 팔꿈치 교정 판단은 보류합니다.';
 }
 if(checks[3].moment!=null){frames[3]=checks[3].moment;reason[3]='뒤쪽 팔 이동 기준 · 팔꿈치 위치 미확인'}
 const rows=spike.map(([name],i)=>{
  const f=frames[i],range=i===3&&f==null&&hit!=null&&hit>take;
  const label=f!=null?time(f).toFixed(2)+'초':range?time(take).toFixed(2)+'–'+time(hit).toFixed(2)+'초':'미확인';
  const basis=f!=null?(marks[i]!=null&&!meta.jumps?'지정 시점':reason[i]):range?'팔 위치 미확인 · 확인할 구간':'추적 근거 부족';
  const check=checks[i];
  return {name,label,basis,f:range?take:f,tip:check.tip,detail:[...notes[i],check.detail].join(' '),check};
 });
 return {rows,intervals,frames,checks,joints};
}

// Screen-space comparisons within one attempt. Thresholds flag differences worth
// reviewing, not normative performance scores or physical load measurements.
function personalReview(a,frames,peak){
 const [stride,plant,take,draw,hit,land]=frames,meta=a.data.auto,proxy=meta.proxy;
 const names=['도움닫기 속도','토스와 출발','도약 방향','팔꿈치 높이','타격 타이밍','착지 균형'];
 const gaps=['연속된 골반 이동이 짧거나 화면 가로 이동이 작습니다.','공 정점이나 타격 후보를 확인하지 못했습니다.','도약 중 골반 위치를 연속으로 확인하지 못했습니다.','타격 팔의 어깨와 팔꿈치가 함께 보이는 구간이 부족합니다.','정점과 타격을 비교할 근거가 부족합니다.','착지 후 양발과 골반을 함께 추적하지 못했습니다.'];
 const out=names.map((name,i)=>({name,status:'판단 보류',detail:gaps[i],tip:''}));
 const set=(i,status,detail,tip)=>out[i]={name:names[i],status,detail,tip};
 const t=f=>sec(a,f),ms=(i,j)=>Math.round(1000*(t(i)-t(j)));
 const med=v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)];
 const range=(l,r,fn)=>{
  const rows=[];
  if(l!=null&&r!=null&&r-l<1800)for(let i=Math.max(l,0);i<=Math.min(a.n-1,r);i++){
   const v=fn(P(a,i),i);if(v!=null)rows.push(v);
  }
  return rows;
 };
 const hips=p=>[p[8],p[9]].every(trusted)?hip(p):null;
 const contacts=Lab.feet(a).map(q=>q.f);
 const measured=contacts.length===3&&contacts[2]<take;
 const [l,m,r]=measured?contacts:[stride,stride!=null&&plant!=null?frame(a,(t(stride)+t(plant))/2):null,plant];
 function speed(x,y){
  if(x==null||y==null||y-x<3||ms(y,x)<80)return;
  const data=range(x,y,(p,f)=>{const h=hips(p);if(h)return {...h,f}});
  if(data.length<(y-x+1)*.8)return;
  const slopes=[];
  for(let i=0;i<data.length;i++)for(let j=i+2;j<data.length;j++){
   const u=data[i],v=data[j];
   if(ms(v.f,u.f)>0)slopes.push((v.x-u.x)/(t(v.f)-t(u.f)));
  }
  return med(slopes);
 }
 const u=speed(l,m),v=speed(m,r);
 if(u*v>0&&Math.abs(u)*(t(m)-t(l))>a.v.videoWidth*.012){
  const delta=Math.round((v/u-1)*100),slow=delta<=-15;
  set(0,slow?'감속 확인':delta>=15?'가속':'비슷한 속도',
    (measured?'마지막 두 걸음':'디딤 전 구간의 전반 → 후반')+' · 골반 가로 속도 '+Math.round(Math.abs(u))+' → '+Math.round(Math.abs(v))+'px/s ('+(delta>0?'+':'')+delta+'%).',
    slow?'디딤 전 속도가 줄었습니다. 같은 토스에서 출발을 조금 늦춰 중간에 기다리는 동작이 줄어드는지 비교하세요.':
    delta>=15?'후반에 속도가 붙었습니다. 이 리듬을 유지한 채 마지막 발을 짚은 뒤 몸이 앞으로 흐르는지 비교하세요.':'두 구간의 속도가 비슷합니다. 마지막 두 걸음의 간격을 조금 줄여 타격 시점이 어떻게 달라지는지 비교하세요.');
 }
 const top=a.data.apex,release=a.data.release;
 const lag=peak!=null&&hit!=null?ms(hit,peak):null;
 const margin=Math.max(65,Math.ceil((proxy?2100:1100)/a.data.fps));
 const late=lag>margin,early=lag!=null&&lag< -margin;
 const supported=meta.near||meta.turn||proxy?.hit!=null;
 if(top!=null&&hit!=null&&top<hit&&supported){
  const ref=release!=null&&release<top?release:top;
  const when=f=>f===ref?'같은 프레임':Math.abs(ms(f,ref))+'ms '+(f<ref?'전':'후');
  const timing=(ref===top?'공 정점':'세터 릴리스')+' 기준 '+(stride!=null?'도움닫기 '+when(stride)+', ':'')+(proxy&&!proxy.shoe?'상승 ':'도약 ')+when(take)+'.';
  set(1,lag==null||proxy?'시차 참고':late?'빠른 진입 가능성':early?'늦은 진입 가능성':'정점 부근',timing,
    proxy||lag==null?'발이 떨어진 시각과 출발의 적절성은 확정할 수 없습니다. 비슷한 높이의 토스에서 이 간격을 비교하세요.':
    late?'내려오며 공을 만났을 가능성이 있습니다. 같은 높이의 토스에서 첫발을 조금 늦춰 정점과의 차이가 줄어드는지 확인하세요.':
    early?'올라가는 중에 공을 만났을 가능성이 있습니다. 같은 토스에서 첫발을 조금 앞당겨 보세요.':'이번 토스에서 공과 몸의 정점 간격을 다음 시도의 비교 기준으로 삼으세요.');
 }
 if(!proxy&&peak!=null&&peak>take){
  const path=range(take,peak,hips),start=path[0],end=path.at(-1);
  if((path.length===peak-take+1||meta.lift&&path.length>=(peak-take+1)*.8&&hips(P(a,take))&&hips(P(a,peak)))&&path.length>=3&&start.y-end.y>Math.max(4,a.v.videoHeight*.009)){
   const dx=end.x-start.x,dy=start.y-end.y,tilt=Math.round(Math.atan2(Math.abs(dx),dy)*180/Math.PI);
   const dir=u!=null&&Math.abs(u)>10?(dx*u>0?'진행 방향':'진행 반대쪽'):(dx>0?'화면 오른쪽':'화면 왼쪽');
   set(2,tilt>45?'가로 이동 우세':'상승 우세','골반 상승 '+Math.round(dy)+'px, '+dir+' '+Math.round(Math.abs(dx))+'px · 수직 기준 '+tilt+'°.',
    tilt>45?'상승보다 화면 가로 이동이 큽니다. 마지막 발을 조금 더 빨리 모아 같은 타점에서 이동량이 줄어드는지 비교하세요.':'골반이 옆으로 이동한 거리보다 높이 올라갔습니다. 다음 시도에서도 같은 위치에서 도약해 보세요.');
  }
 }
 const k=a.data.hand;
 if(!proxy&&hit!=null&&meta.near){
  const arms=range(Math.max(take,frame(a,t(hit)-.23)),hit-1,(p,f)=>{
   const sh=p[k-4],el=p[k-2],wr=p[k];
   if(![sh,el,wr].every(trusted)||wr.y>el.y||parseInt(angle(sh,el,wr))>=155)return;
   const len=Math.hypot(sh.x-el.x,sh.y-el.y);
   if(len>=6)return {f,elev:Math.round(Math.asin((sh.y-el.y)/len)*180/Math.PI)};
  });
  const pair=arms.slice(1).flatMap((q,i)=>q.f===arms[i].f+1?[Math.min(q.elev,arms[i].elev)]:[]);
  if(pair.length){
   const elev=Math.max(...pair);
   set(3,elev< -15?'팔꿈치가 낮게 보임':'어깨 높이 부근 이상','타격 직전 두 프레임 연속 도달한 위팔 각도는 화면 수평선 기준 '+elev+'°입니다.',
    elev< -15?'팔꿈치가 어깨 아래에 머뭅니다. 공 없이 천천히 팔을 당겨 어깨 높이에서 멈춰 보고 같은 시점과 비교하세요.':'팔꿈치가 어깨 높이 부근까지 올라옵니다. 더 높이 들기보다 이 위치에서 손이 앞으로 나가는 순서를 비교하세요.');
  }
 }
 if(meta.lift&&plant!=null&&take!=null){
  set(1,meta.soles?'신발 하단 기준':'발목·골반 기준','디딤 후보에서 도약까지 영상 기준 '+ms(take,plant)+'ms입니다.','골반이 가장 낮을 때부터 발이 뜰 때까지 멈추는 구간이 있는지 보세요.');
 }
 if(meta.turn&&t(land)-t(take)>1.1){
  set(4,'방향 전환 확인','영상의 재생 시간이 길어 정점 대비 타격 시차 평가는 보류했습니다.','손과 공이 가까워질 때 몸이 계속 올라가는지 확인하세요.');
 }else if(lag!=null&&supported){
  const phase=lag===0?'과 같은 프레임':('보다 '+Math.abs(lag)+'ms '+(lag>0?'뒤':'앞'));
  set(4,late?'정점 이후':early?'정점 이전':'정점 부근','타격 후보가 '+(proxy?'머리':'골반')+' 정점'+phase+'입니다.',
   late?'정점을 지난 뒤 공의 방향이 바뀌었는지 확인하세요. 다음에는 팔 당기기를 조금 먼저 시작해 차이를 비교하세요.':
   early?'몸이 더 올라가기 전에 팔이 펴졌는지 확인하세요. 준비 동작을 유지하며 공을 조금 더 높은 위치에서 만나 보세요.':
   '이 차이만으로 타격이 빠르거나 늦다고 보기 어렵습니다. 지금의 스윙 리듬을 유지하세요.');
 }
 if(!proxy){
  const rows=range(land,frame(a,t(land)+.25),(p,f)=>{
   const h=hips(p),l=p[12],r=p[13];
   if(!h||![l,r].every(trusted))return;
   const width=Math.abs(r.x-l.x),leg=(l.y+r.y)/2-h.y;
   if(width<Math.max(8,leg*.25)||leg<8||Math.abs(l.y-r.y)>leg*.14)return;
   return {f,x:(h.x-(l.x+r.x)/2)/width};
  });
  const values=rows.map(p=>p.x),offset=med(values);
  if(rows.length>=3&&ms(rows.at(-1).f,rows[0].f)>=65){
   const side=offset>0?'오른쪽':'왼쪽',lean=Math.abs(offset)>.25;
   set(5,lean?'한쪽 치우침 확인':'중앙 부근','착지 직후 골반 중심이 양발 중점에서 화면 '+side+'으로 발 간격의 '+Math.round(Math.abs(offset)*100)+'% 벗어났습니다. 실제 체중 분배는 알 수 없습니다.',
    lean?'화면 '+side+'으로 골반이 치우칩니다. 양발 사이에 골반을 두고 착지한 자세를 한 박자 유지해 보세요.':'골반 중심이 두 발 사이에 머뭅니다. 착지 후 같은 위치에서 다음 동작을 시작할 수 있는지 확인하세요.');
  }
 }
 // Report kit motion as a separate observable, never as foot pressure or a joint angle.
 const track=a.data.track;
 if(proxy&&track){
  const band=(l,r)=>range(l,r,(_,f)=>track[f]&&!track[f].h?{...track[f],f}:null);
  const rise=band(take,peak),base=rise[0],high=rise.at(-1);
  if(rise.length>=4&&base.f<=take+1&&high.f>=peak-1&&base.y-high.y>5){
   const dx=high.x-base.x,dy=base.y-high.y,ratio=Math.abs(dx)/dy;
   set(2,'허리 부근 이동 추정','상승 중 유니폼이 화면 '+(dx<0?'왼쪽':'오른쪽')+'으로 '+Math.round(Math.abs(dx))+'px, 위로 '+Math.round(dy)+'px 이동했습니다.',
    ratio>1.25?'화면에서 가로 이동이 더 큽니다. 바닥 선을 기준으로 도약 위치와 착지 위치를 비교하세요.':'이 구간에서는 가로 이동이 상승량보다 크게 두드러지지 않습니다. 같은 위치에서 도약을 반복해 보세요.');
  }
  const arm=band(take,hit==null?peak:hit-1).filter(q=>q.rear&&P(a,q.f)[2]&&P(a,q.f)[3]);
  if(arm.length>=3&&hit!=null){
   const shifts=arm.map(q=>{const p=P(a,q.f);return {f:q.f,v:(p[2].y+p[3].y)/2-q.rear.y}});
   const last=shifts.at(-1),first=shifts[0];
   if(last.f-first.f>=2&&last.f-first.f<=shifts.length+2){
    const up=Math.round(last.v-first.v);
    set(3,'팔 움직임 추정','타격 '+ms(hit,last.f)+'ms 전까지 어깨선 대비 뒤쪽 팔 후보가 '+Math.abs(up)+'px '+(up>=0?'올라갔습니다.':'내려갔습니다.'),
    '팔꿈치 각도는 가려져 확인하기 어렵습니다. 이 구간에서 뒤쪽 팔이 올라온 뒤 손이 공을 향하는지 천천히 비교하세요.');
    // Mark the onset of a sustained rear-arm observation, not the last
    // frame before the patch disappears into the other athlete.
    const onset=shifts.find((q,i)=>{
     const f=q.f,third=track[f+2]?.rear;
     // A rear-arm pixel observation is independent of the waist tracker.
     // Require two consecutive frames and support in the next shoulder crop.
     return f>take&&shifts[i+1]?.f===f+1&&f+2<hit&&third&&P(a,f+2)[2]&&P(a,f+2)[3]&&
      Lab.distance(track[f+1].rear,third)<a.v.videoHeight*.045;
    });
    if(onset)out[3].moment=onset.f;
   }
  }
  const after=band(land,frame(a,t(land)+.3));
  if(after.length>=5&&ms(after.at(-1).f,after[0].f)>=150){
   const dx=med(after.slice(-2).map(q=>q.x))-med(after.slice(0,2).map(q=>q.x));
   set(5,'하강 후 이동 추정','하강 종료 후 '+ms(after.at(-1).f,after[0].f)+'ms 동안 허리 부근이 화면 '+(dx<0?'왼쪽':'오른쪽')+'으로 약 '+Math.round(Math.abs(dx))+'px 이동했습니다.',
    '양발 하중은 알 수 없습니다. 이동이 착지 직후의 쏠림인지 다음 동작을 위한 첫걸음인지 확인하세요.');
  }
 }
 const lower=range(plant==null?null:Math.max(0,plant-3),plant,(p,f)=>{
  const angles=[8,9].map(j=>[p[j],p[j+2],p[j+4]]).filter(v=>v.every(trusted)).map(v=>parseInt(angle(...v))).filter(Number.isFinite);
  if(angles.length===2&&Math.abs(angles[0]-angles[1])<32)return med(angles);
 });
 if(lower.length>=3)out[1].detail+=' 디딤 부근 무릎 내각 약 '+med(lower)+'°.';
 const axisRows=range(plant,take,p=>{
  const h=Lab.axis(p,8,true),b=Lab.axis(p,2,true);
  if(h==null||b==null)return;
  const d=Math.abs((b-h+540)%360-180);if(d<=90)return d;
 });
 if(axisRows.length>=4&&axisRows.length>=.75*(take-plant+1)&&Math.max(...axisRows)-Math.min(...axisRows)<40){
  out[2].detail+=' 어깨·골반 방향 차이 중앙값 '+Math.round(med(axisRows))+'° (모델 깊이 추정).';
 }
 return out;
}
// This layer never promotes fitted or interpolated points to measured joints.
function jointReview(a,frames){
 const [,plant,,,hit]=frames;
 const out={};
 const median=v=>v.sort((x,y)=>x-y)[v.length>>1];
 const inner=(p,j)=>{
  const set=[p[j-4],p[j-2],p[j]];
  if(set.some(q=>!q||q.filled))return;
  const approx=set.some(q=>!trusted(q));
  // A multi-crop consensus is eligible for a range only. A single
  // interpolated or fitted point is never treated as a measured angle.
  if(approx&&!(j>=12&&trusted(set[0])&&set[1].agreed&&set[2].agreed))return;
  const len=Lab.distance(set[0],set[1]),fore=Lab.distance(set[1],set[2]);
  if(Math.min(len,fore)<7||Math.max(len,fore)>1.85*Math.min(len,fore))return;
  const v=parseInt(angle(...set.map(q=>({...q,h:false}))));
  if(Number.isFinite(v))return {v,approx};
 };
 if(plant!=null){
  const legs=[12,13].map(j=>{
   const rows=[];
   for(let f=Math.max(0,plant-1);f<=Math.min(a.n-1,plant+1);f++){
    const q=inner(P(a,f),j);if(q)rows.push(q);
   }
   if(rows.length<2||Math.max(...rows.map(q=>q.v))-Math.min(...rows.map(q=>q.v))>26)return;
   return {v:median(rows.map(q=>q.v)),samples:rows.map(q=>q.v),approx:rows.some(q=>q.approx)};
  }).filter(Boolean);
  if(legs.length){
   const v=legs.map(q=>q.v).sort((x,y)=>x-y);
   out.knee=(v.length===2?v.join('–'):v[0])+'°';
   out.kneeNote='2D · '+(legs.length===2?'양쪽 내각 범위':'한쪽 내각');
  }
  // A hidden knee often has only two independent estimates. Picking
  // the higher of those two biases the result toward an extended leg.
  if(legs.some(q=>q.approx)){
   const values=legs.flatMap(q=>q.samples).map(x=>Math.round(x/5)*5);
   const lo=Math.min(...values),hi=Math.max(...values);
   out.knee=lo===hi?'약 '+lo+'°':lo+'–'+hi+'°';
   out.kneeNote='가림 추정 · 디딤 전후 '+(legs.length===2?'양쪽':'한쪽')+' · 5° 단위';
  }
  const band=a.data.auto?.kneeBand;
  if(band&&out.knee){
   out.knee=band[0]===band[1]?'약 '+band[0]+'°':band.join('–')+'°';
   out.kneeNote='디딤 전후 · 확대 비교 범위';
  }
  const start=Math.max(frames[0]??0,frame(a,Math.max(0,sec(a,plant)-.4))),series=[];
  for(let f=start;f<=plant;f++){
   const p=P(a,f),b=Lab.axis(p,2,true),h=Lab.axis(p,8,true);
   if(b!=null&&h!=null&&Math.abs((b-h+540)%360-180)<60)series.push({f,b,h});
  }
  if(series.length>=7&&series.length>=.75*(plant-start+1)&&series[0].f<=start+1&&series.at(-1).f>=plant-1){
   const change=k=>{
    const v=series.map(q=>(q[k]-series[0][k]+540)%360-180);
    if(v.some((n,i)=>i&&Math.abs(n-v[i-1])>35))return;
    return Math.abs(Math.round(median(v.slice(-3))-median(v.slice(0,3))));
   };
   const b=change('b'),h=change('h');
   if(b!=null&&h!=null)out.turn='어깨 '+b+'° · 골반 '+h+'°';
  }
 }
 if(hit!=null){
  const el=inner(P(a,hit),a.data.hand);
  if(el&&[hit-1,hit+1].some(f=>f>=0&&f<a.n&&Math.abs(inner(P(a,f),a.data.hand)?.v-el.v)<=24)){
   out.elbow=el.v+'°';out.fit=false;
  }else{
   const k=a.data.hand,p=P(a,hit),w=p[k],range=w?.bounds;
   if(range&&w.fit&&p[k-2]?.fit&&trusted(p[0])&&p[k-4]&&
      Lab.distance(p[0],w)<Lab.distance(w,p[k-2])*.82&&
      [hit-1,hit+1].some(f=>P(a,f)[k]&&Lab.distance(w,P(a,f)[k])<Lab.distance(w,p[k-2])*1.95)){
    const lo=Math.floor(range[0]/5)*5,hi=Math.ceil(range[1]/5)*5;
    if(hi>lo){out.elbow=lo+'–'+hi+'°';out.fit=true}
   }
  }
 }
 return out;
}
// One observation and one practice cue. Keep full evidence in the report.
function courtCue(a,review,i){
 if(review.cues)return review.cues[i];
 const {frames,rows}=review,c=rows[i].check;
 const [start,plant,take,draw,hit,land]=frames;
 const alt=a.data.auto.proxy,dt=(x,y)=>Math.abs(sec(a,y)-sec(a,x)).toFixed(2)+'초';
 const status=c.status;
 if(rows[i].f==null)return ['이 장면은 확인하기 어려워요',rows[i].basis,'다음 촬영에는 첫걸음부터 두 발까지 담아 주세요.'];
 if(i===0&&plant!=null){
  const slow=status==='감속 확인';
  return [slow?'발을 딛기 전에 느려졌어요':status==='가속'?'마지막 걸음에 속도가 붙어요':'마지막 두 걸음을 보세요',
   '도움닫기 시작부터 발 디딤까지 약 '+dt(start,plant)+' 걸렸어요.',
   slow?'같은 토스에서 출발을 조금 늦춰 보세요. 중간에 멈추는 시간이 줄었는지 비교하세요.':'발을 디딜 때까지 같은 리듬으로 세 번 반복해 보세요.'];
 }
 if(i===1&&a.data.auto.lift&&take>plant)return ['발을 딛고 골반이 낮아져요','영상에서 도약 후보까지 '+dt(plant,take)+' 남은 장면이에요.','골반이 낮아졌다가 멈추지 않고 올라가는지 느린 화면으로 보세요.'];
 if(i===1&&take>plant)return ['발을 딛고 올라가는 순간',
  '발 디딤부터 '+(alt&&!alt.shoe?'몸이 올라갈':'도약할')+' 때까지 약 '+dt(plant,take)+' 걸렸어요.',
  '마지막 두 발을 짚는 소리에 맞춰 보세요. 두 번째 발까지 쉬지 않고 이어지나요?'];
 if(i===2&&a.data.auto.lift){
  const from=hip(P(a,take)),to=hip(P(a,spikeReview.metrics(a).peak));
  if(trusted(from)&&trusted(to)&&from.y-to.y>4)return ['도약 후 골반의 움직임','화면에서 위로 약 '+Math.round(from.y-to.y)+'px, 옆으로 약 '+Math.round(Math.abs(from.x-to.x))+'px 움직였어요.','마지막 발을 디딘 곳과 착지한 곳을 바닥 선으로 비교해 보세요.'];
  return ['발목과 골반이 올라갔어요','한쪽 발이 가려져 도약 시간을 추정했어요.','옆에서 촬영해 두 발이 바닥에서 떨어지는 순서를 확인하세요.'];
 }
 if(i===2){
  const u=a.data.track?.[take],v=a.data.track?.[alt?.peak];
  if(status==='허리 부근 이동 추정'&&u&&v&&!u.h&&!v.h&&u.y-v.y>5){
   const left=v.x<u.x,big=Math.abs(v.x-u.x)>(u.y-v.y)*1.25;
   return [big?'위보다 옆으로 더 많이 움직여요':'몸이 위로 올라가요',
    '화면에서 허리가 '+(left?'왼쪽':'오른쪽')+'으로 이동하며 올라갔어요. 화살표는 정점까지의 이동이에요.',
    big?'착지 후에도 쏠린다면 마지막 걸음을 줄여 보세요. 같은 토스 세 번으로 착지 위치를 비교하세요.':'같은 위치에서 뛰며 공을 만나는 높이가 일정한지 보세요.'];
  }
  if(['가로 이동 우세','상승 우세'].includes(status))return [status==='가로 이동 우세'?'가로 이동이 더 커요':'위로 더 많이 올라가요','도약부터 정점까지 화면 속 골반의 움직임을 비교했어요.','바닥 선을 기준으로 도약한 곳과 착지한 곳을 비교하세요.'];
 }
 if(i===3){
  if(draw==null&&hit!=null)return ['팔을 당기는 구간을 확인하세요','도약부터 타격 후보까지 '+dt(take,hit)+' 구간입니다. 팔꿈치는 가려졌어요.','여기서는 각도를 판단하기 어려워요. 옆에서 찍은 영상과 팔의 이동 순서를 비교하세요.'];
  if(status==='팔꿈치가 낮게 보임')return ['팔꿈치가 어깨 아래에 있어요','타격 직전 팔을 접은 두 장면에서 확인했어요.','공 없이 천천히 팔을 당겨 어깨 높이에서 멈추고 비교해 보세요.'];
  if(draw!=null&&hit>draw&&c.moment!=null)return ['뒤쪽 팔이 보이는 구간이에요','약 '+dt(draw,hit)+' 뒤 공의 방향이 바뀌어요. 팔꿈치는 가려졌어요.','느린 화면에서 앞손이 내려갈 때 타격 팔이 앞으로 이어지는지 보세요.'];
  if(status==='어깨 높이 부근 이상')return ['팔꿈치가 어깨 높이까지 올라와요','타격 직전 두 장면에서 팔을 접은 모습이 보여요.','팔꿈치를 당긴 다음 손이 공을 향하는 순서로 천천히 반복하세요.'];
 }
 if(i===4&&hit!=null&&a.data.auto.turn){
  const peak=spikeReview.metrics(a).peak;
  if(sec(a,land)-sec(a,take)>1.1)return ['공이 방향을 바꾼 순간','영상에서 도약 후보 '+dt(take,hit)+' 뒤예요. 손과 공의 접촉은 추정입니다.','이 장면에서 어깨가 올라오는 순간과 손이 공을 향해 뻗는 순서를 확인하세요.'];
  if(peak!=null)return ['공이 방향을 바꾼 순간',Math.abs(peak-hit)<=2?'골반이 가장 높을 때와 비슷해요.':'영상에서 골반이 가장 높을 때보다 약 '+dt(hit,peak)+(hit<peak?' 앞서':' 늦게')+' 공의 방향이 바뀌었어요.','같은 높이의 토스를 세 번 받아 보세요. 공을 만날 때 몸이 올라가는지 내려오는지 확인하세요.'];
 }
 if(i===4&&hit!=null){
  const peak=alt?.peak??spikeReview.metrics(a).peak;
  if(peak!=null&&['정점 부근','정점 이후','정점 이전'].includes(status)){
   const near=status==='정점 부근',late=hit>peak;
   return [near?'정점 부근에서 타격한 듯해요':late?'내려오며 타격한 듯해요':'올라가며 타격한 듯해요',
    (alt?'머리':'골반')+'가 가장 높을 때'+(peak===hit?'': '보다 약 '+dt(hit,peak)+(late?' 뒤':' 앞'))+(alt||a.data.auto.turn?' 공의 방향이 바뀌었어요.':' 공과 손목이 가까워졌어요.'),
    near?'같은 높이의 토스를 세 번 받아 보세요. 정점 부근에서 다시 공을 만나는지 보세요.':late?'같은 토스에서 팔을 조금 일찍 당겨 보세요. 정점과의 시간 차이를 비교하세요.':'같은 토스에서 조금 더 올라간 뒤 공을 만나 보세요.'];
  }
  if(a.data.auto.turn)return ['공이 방향을 바꾼 순간','손과 공의 접촉은 확인하기 어려워요.','분홍색 선이 시작하는 위치와 손의 위치를 비교하세요.'];
  return ['손목이 가장 높아진 순간','공과 손의 접촉은 확인되지 않았어요.','다음에는 공과 타격하는 손이 함께 보이게 찍어 주세요.'];
 }
 if(i===5){
  if(status==='한쪽 치우침 확인')return ['착지 후 골반이 한쪽에 있어요','양발 사이의 중심과 골반 위치에 차이가 보여요.','착지 자세를 한 박자 유지하고 골반이 두 발 사이에 오는지 보세요.'];
  if(status==='중앙 부근')return ['골반이 양발 사이에 있어요','착지 직후 골반의 위치를 확인했어요.','한 박자 균형을 잡은 뒤 다음 동작으로 이어가세요.'];
  if(a.data.auto.lift)return ['발목이 다시 내려왔어요','영상 기준 도약부터 착지 후보까지 '+dt(take,land)+' 걸렸어요.','발이 닿은 뒤 첫걸음이 어느 방향으로 향하는지 확인하세요.'];
  if(alt?.shoe)return ['신발이 바닥으로 돌아와요',hit==null?'신발의 하단과 바닥 위치를 비교했어요.':'타격 후보 약 '+dt(hit,land)+' 뒤예요. 신발 기준 체공 추정은 '+dt(take,land)+'예요.','첫발이 닿은 뒤 한 박자 멈춰 보세요. 다음 걸음 없이 균형을 잡을 수 있나요?'];
  if(alt)return ['착지는 머리 높이로 추정했어요',hit!=null?'타격 추정 시점에서 약 '+dt(hit,land)+' 뒤 머리의 하강이 끝나요.':'머리 움직임으로 착지 구간을 추정했어요.','발이 다시 보일 때 몸이 계속 쏠리는지, 다음 걸음을 내딛는지 확인하세요.'];
 }
 return ['이 구간은 판단을 보류했어요',c.detail.split('. ')[0],'다음에는 선수와 공이 겹치지 않는 옆쪽에서 촬영해 보세요.'];
}
function stageEvidence(a,r,i){
 const z=a.data.auto?.proxy,j=r.joints;
 if(i===1&&j.knee)return (j.kneeNote.includes('양쪽')?'양쪽 무릎 ':'무릎 ')+j.knee+(j.kneeNote.includes('가림')?' · 추정':' · 화면 각도');
 if(i===4&&j.elbow)return '팔꿈치 '+j.elbow+(j.fit?' · 윤곽 추정':' · 화면 각도');
 if(r.floor&&(i===2||i===5))return '발이 가려져 지면 접촉 시점 미확인';
 if(a.data.auto.soles&&(i===2||i===5))return '신발 하단 · 바닥 기준 추정';
 if(a.data.auto.lift&&(i===2||i===5))return '발목 · 골반 기준 추정';
 if(z?.shoe&&(i===2||i===5))return '신발 기준 체공 약 '+(sec(a,z.land)-sec(a,z.take)).toFixed(2)+'초';
 return '';
}
function lesson(a,r){
 if(r.cues)return {focus:r.focus,cue:r.cues[r.focus]};
 const status=i=>r.checks[i].status;
 const keep=[4,0,5,3].find(i=>['정점 부근','가속','중앙 부근','어깨 높이 부근 이상'].includes(status(i))&&r.frames[i]!=null);
 const change=[4,3,5,0,2].find(i=>['정점 이후','정점 이전','팔꿈치가 낮게 보임','한쪽 치우침 확인','감속 확인','가로 이동 우세'].includes(status(i))&&r.frames[i]!=null);
 const side=status(2)==='허리 부근 이동 추정'&&courtCue(a,r,2)[0].includes('옆으로');
 const focus=change??(side?2:keep??[4,0,1,3,5,2].find(i=>r.frames[i]!=null&&r.checks[i].tip)??2);
 return {keep,focus,cue:courtCue(a,r,focus),positive:keep!=null?courtCue(a,r,keep):null};
}
