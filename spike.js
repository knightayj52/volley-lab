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
