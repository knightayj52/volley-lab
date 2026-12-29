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
      if(frames.length===land-take+1){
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
 const meta=a.data.auto;
 if(!meta||!isAttack(a.i))return;
 const proxy=meta.proxy,marks=M(a),frames=spike.map((_,i)=>marks[i]??null);
 if(proxy)for(const [i,k] of [[2,'take'],[4,'hit'],[5,'land']])frames[i]??=proxy[k]??null;
 const take=frames[2],hit=frames[4],land=frames[5];
 if(take==null||land==null||take>=land)return;
 const time=f=>sec(a,f),duration=(l,r)=>l!=null&&r!=null&&l<r?(time(r)-time(l)).toFixed(2)+'초':null;
 const offset=(f,g)=>Math.round((time(f)-time(g))*1000);
 const relative=(f,g)=>{const ms=offset(f,g);return !ms?'과 같은 프레임':'보다 '+Math.abs(ms)+'ms '+(ms>0?'뒤':'앞')};
 const reason=['발목 간격이 큰 도움닫기 장면','디딤 직전 골반이 가장 낮은 장면','두 발목이 올라간 장면','타격 팔꿈치가 가장 굽은 장면',meta.near?'공과 손목이 가까운 장면':'손목이 가장 높은 장면','발목이 기준 높이로 돌아온 장면'];
 if(proxy){
  reason[2]='머리 상승 기준 · 발이 떨어진 순간은 미확인';
  reason[4]='공의 방향 변화 기준 · 손 접촉 미확인';
  reason[5]='머리 하강 기준 · 발이 닿은 순간은 미확인';
 }
 // Find a sustained approach and the final wide step before occlusion.
 const steps=[];
 for(let f=frame(a,Math.max(0,time(take)-1.35));f<take;f++){
  const p=P(a,f),l=p[12],r=p[13],h=p[1];
  if(![l,r,h].every(trusted))continue;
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
  [proxy?'상승 → 하강 종료 (추정)':'체공시간',duration(take,land)],
  [proxy?'상승 → 타격 후보':'도약 → 타격 후보',duration(take,hit)],
  [proxy?'타격 후보 → 하강 종료':'타격 후보 → 착지',duration(hit,land)]
 ].filter(([,v])=>v);
 const notes=spike.map(()=>[]);
 if(stride!=null&&plant!=null)notes[0].push('디딤까지 '+duration(stride,plant)+'.');
 if(plant!=null)notes[1].push((proxy?'상승':'도약')+'까지 '+duration(plant,take)+'.');
 if(a.data.apex!=null)notes[2].push('공 정점'+relative(take,a.data.apex)+'입니다.');
 if(draw!=null&&hit!=null)notes[3].push('타격 후보까지 '+duration(draw,hit)+'.');
 const peak=proxy?.peak??spikeReview.metrics(a).peak;
 if(peak!=null&&hit!=null)notes[4].push((proxy?'머리':'골반')+' 정점'+relative(hit,peak)+'입니다.');
 if(!proxy&&hit!=null){
  const elbow=spikeReview.metrics(a).elbow;
  if(elbow&&elbow!=='—')notes[4].push('팔꿈치 내각 '+elbow+'.');
 }
 if(hit!=null)notes[5].push('타격 후보에서 '+duration(hit,land)+' 뒤입니다.');
 const rows=spike.map(([name,,tip],i)=>{
  const f=frames[i],range=i===3&&f==null&&hit!=null&&hit>take;
  const label=f!=null?time(f).toFixed(2)+'초':range?time(take).toFixed(2)+'–'+time(hit).toFixed(2)+'초':'미확인';
  const basis=f!=null?(marks[i]!=null&&!meta.jumps?'지정 시점':reason[i]):range?'팔 위치 미확인 · 확인할 구간':'추적 근거 부족';
  if(proxy&&i===4)tip='공의 방향이 바뀌기 직전에 타격 팔이 어깨 앞쪽에서 길게 펴지는지 확인하세요.';
  return {name,label,basis,f:range?take:f,tip,detail:notes[i].join(' ')};
 });
 return {rows,intervals,frames};
}
