'use strict';
window.quickAnalyze=(()=>{
 let simple=true,job=null;
 const dialog=$('autoDialog'),progress=$('scanProgress'),body=$('autoBody');
 function mode(on){
  if(busy||rec?.state==='recording')return;
  stop();aiming=false;contactTarget=null;$('edit').open=false;
  simple=on;document.body.classList.toggle('simple',on);
  $('simpleMode').setAttribute('aria-pressed',String(on));
  $('expertMode').setAttribute('aria-pressed',String(!on));
  if(on&&!isAttack(idx))tab(2);
  if(on&&s.data.auto&&s.n)zoom=true;
  refresh();
 }
 let current,selected,shown;
 function cue(){
  const box=$('liveCoach');
  const info=simple&&current?.clip===s&&current.data===s.data?current.review:null;
  let row;
  if(info&&sec(s,s.f)<=sec(s,info.frames[5])+.85){
   row=info.rows.findLast(q=>q.f!=null&&q.f<=s.f&&!q.basis.includes('팔 위치 미확인'));
   if(info.frames[3]==null&&info.frames[4]!=null&&s.f>info.frames[2]&&s.f<info.frames[4])row=info.rows[3];
   if(selected?.f===s.f)row=selected;else selected=null;
  }
  if(shown===row)return;
  shown=row;box.hidden=!row;
  Array.from($('jumpStrip').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(!!row&&info.rows[i]===row)));
  if(row){const [title,fact,tip]=courtCue(s,info,info.rows.indexOf(row));box.replaceChildren(tag('b',row.name+' · '+row.label+'　'+title),tag('div',fact),tag('p',tip));
   const extra=stageEvidence(s,info,info.rows.indexOf(row));
   if(extra)box.append(tag('small',extra,'observed'));
  }
 }
 function render(){
  current=selected=shown=null;
  const panel=$('takeaway');panel.replaceChildren();panel.hidden=true;
  $('liveCoach').hidden=true;
  const strip=$('jumpStrip');strip.replaceChildren();strip.hidden=true;
  if(!simple)return;
  document.body.classList.toggle('waitingVideo',!s.n);
  const a=s,meta=a.data.auto;
  body.replaceChildren();
  const line=(str,type='p')=>body.append(tag(type,str));
  $('autoReport').hidden=!a.n||!Object.keys(a.data.points).length;
  $('autoRetry').hidden=!a.n;
  $('autoRetry').textContent=meta?'다시 분석':'자동 분석 시작';
  $('autoTitle').textContent=!a.n?'스파이크 촬영 팁':a.issue||(!meta?'현재 영상':meta.jump?'내 스파이크 분석':meta.descent!=null?'공 경로 다시 보기':meta.proxy?'공격 장면 추정':meta.jumps?'점프 분석 결과':meta.set!=null?'토스 동작 후보':'선수 추적 결과');
  if(!a.n){
   line('선수 한 명은 자동으로 추적합니다. 가로와 세로 영상 모두 사용할 수 있습니다.');
   line('도움닫기부터 착지까지 발과 공이 모두 보이는 짧은 영상을 추천합니다. 처음에는 인터넷에서 분석 모델을 내려받습니다.','small');
   return;
  }
  if(a.issue)line(a.detail);
  if(!meta){if(!a.issue)line('기존 기록은 그대로 유지됩니다. 상세 리포트나 전문가 모드에서 확인하세요.');return}
  const evidence=tag('details','','evidence'),more=(str)=>evidence.append(tag('small',str));evidence.append(tag('summary','측정값 · 자세 감지 '+meta.frames+' / '+a.n+' 프레임'));
  more('감지 수는 같은 선수임을 확인한 비율이 아닙니다. 점선 상자는 몸통 추정 위치이며 안쪽 점선 관절은 겹침을 보정한 추정치입니다.');
  more('자세 감지 '+meta.frames+' / '+a.n+' 프레임'+(meta.filled?' · 보간 '+meta.filled+'프레임':'')+' · 공 후보 '+meta.balls+' 프레임'+(meta.jumps>1?' · 점프 '+meta.jumps+'회 중 대표 장면':'') ,'small');
  if(meta.isolated)more('겹친 선수 분리 · '+meta.isolated+'프레임에서 여러 확대 결과가 일치한 관절을 점선으로 표시했습니다.');
  if(a.data.track)more('유니폼으로 재확인한 자세 '+(meta.recovered||0)+'프레임 · 민트색은 옷 위치, 점선은 가림 추정입니다.','small');
  const hit=M(a)[4],m=spikeReview.metrics(a),c=Lab.chain(a),t=Lab.timing(a),r=strike(a);
  const grid=tag('div','','stats'),links=tag('div','','tools');
  function stat(k,v){
   if(v==null||v==='—')return;
   const d=tag('div','','stat');d.append(tag('small',k),tag('b',v));grid.append(d);
  }
  function jump(k,f){
   if(f==null)return;
   const b=tag('button',k+' '+sec(a,f).toFixed(2)+'초','stepLink');
   b.onclick=()=>{stop();seek(f);$('stage').scrollIntoView({block:'nearest'})};links.append(b);
  }
  const review=attackReview(a),alt=meta.proxy;
  if(review)current={clip:a,data:a.data,review};
  const summary=tag('div','','signals');
  const zones=Object.keys(a.data.zones||{}).length;
  const signals=[
   ['선수',zones?'가림 '+zones+'장':meta.frames<a.n*.8?'일부 놓침':meta.filled?'일부 보간':'자세 감지',!zones&&!meta.filled&&meta.frames>=a.n*.8],
   ['공',meta.balls?'경로 '+meta.balls+'장':'경로 미확인',!!meta.balls],
   ['도약',review?.floor?'상승 구간':alt?.shoe||meta.soles?'신발 추정':alt?'머리 추정':meta.lift?'발목·골반':review?'양발 추정':'미확인',!!review&&!meta.lift&&(!alt||alt.shoe)],
   ['타격',review?.hasHit===false?'접촉 미확인':meta.turn||alt?.hit!=null?'방향 변화':meta.near?'손목 근접':hit!=null?'손목 추정':'미확인',meta.near]
  ];
  for(const [name,note,good] of signals)summary.append(tag('span',name+' · '+note,good?'solid':'limited'));
  body.append(summary);
  if(meta.skipped)line('읽지 못한 '+meta.skipped+'프레임을 제외하고 분석했어요.','small');
  if(a.previewFailed)line('분석을 마쳤어요. 자동 이동이 안 되면 탐색 막대로 원하는 장면을 확인하세요.','small');
  if(review)for(const [label,value] of review.intervals)stat(label,value);
  if(review?.joints?.turn)more((review.joints.turnPhase||'도움닫기 후반 → 발 디딤')+' · 회전 변화량 '+review.joints.turn+' (단일 영상의 깊이 추정).');
  if(review?.joints?.knee)stat('디딤 무릎 · '+review.joints.kneeNote,review.joints.knee);
  if(review?.joints?.elbow)stat(review.joints.fit?'팔꿈치 · 윤곽 추정':'타격 팔꿈치 · 2D',review.joints.elbow);
  else if(!review)stat('팔꿈치 각도',m.elbow);
  if(review?.joints?.kneeNote?.includes('가림'))more('다리가 겹칠 때 몇 픽셀의 차이로 무릎 내각이 크게 달라집니다. 양쪽 수치로 좌우 불균형을 판단하지 마세요.','small');
  if(!String(m.rise).includes('px'))stat('골반 상승폭',m.rise);
  if(c.depth&&c.max!=null)stat('어깨 · 골반 각도 차이',c.max+'°');
  if(meta.near){stat('화면상 공 속도',r.speed);stat('비행각',r.angle)}
  if(t.jump!=null)stat('릴리스 → 도약',t.jump+' ms');

  if(alt)more(alt.shoe?'신발 하단이 바닥에서 멀어지고 돌아오는 시점으로 추정했습니다. 겹친 발의 실제 접촉과 차이가 날 수 있습니다.':'발이 가려져 머리 움직임으로 도약과 착지 구간을 추정했습니다. 실제 체공시간과 다를 수 있습니다.','small');
  evidence.append(grid);
  jump('토스 후보',meta.set);jump('릴리스',a.data.release);jump('공 정점',a.data.apex);
  if(alt)jump('머리 정점',alt.peak);else jump('골반 정점',m.peak);
  if(!review)M(a).forEach((f,i)=>jump(i===4?'타격 후보':spike[i][0],f));
  if(meta.descent!=null&&!meta.jump&&!review?.hasHit){
   jump(meta.bend!=null?'공 방향 전환 후보':'공 하강 구간 끝',meta.descent);
   line('공이 내려오는 경로를 찾았어요. '+(meta.bend!=null?'분홍 선은 방향 전환 후의 이동입니다. ':'')+'손과의 접촉은 확인되지 않았어요.','small');
  }
  const moment=review?.target??alt?.hit??hit??meta.descent??alt?.peak;
  if(moment!=null){
   const replay=tag('button','▶ 공격 다시 보기 · 0.25×','primary');
   replay.onclick=()=>{
    stop();zoom=meta.descent==null;$('rate').value='.25';
    const start=frame(a,Math.max(0,Math.min(sec(a,moment)-1.45,sec(a,review?.frames[0]??moment)-.15)));
    const end=frame(a,Math.max(sec(a,moment)+.85,sec(a,review?.frames[5]??moment)+.25));
    seek(start);a.reviewEnd=end;play();$('stage').scrollIntoView({block:'nearest'});
   };
   body.append(replay);
  }
  if(review){
   strip.hidden=false;
   const {keep,positive,focus,cue}=lesson(a,review);
   panel.hidden=false;
   panel.append(tag('small','MY SPIKE   /   '+(review.action||'오늘의 분석')));
   if(positive&&keep!==focus)panel.append(tag('div','유지할 점  ·  '+positive[0],'positive'));
   panel.append(tag('h2',cue[0]));
   if(review.cues){
    panel.append(tag('div',cue[1],'observed'));
    const timing=tag('div','','jumpTiming');
    for(const [i,name] of [[2,review.floor?'상승':'도약'],[4,review.hitTitle||'타격 후보'],[5,review.floor?'하강':'착지']]){
     const btn=tag('button',name);
     btn.append(tag('b',i===4&&!review.hasHit&&review.hitTitle==='공중 구간'?'접촉 미확인':review.rows[i].label));
     btn.onclick=()=>{stop();selected=review.rows[i];seek(review.rows[i].f);$('stage').scrollIntoView({block:'nearest'})};
     timing.append(btn);
    }
    panel.append(timing,tag('small',review.intervals[0].join(' ')+' · '+review.evidence));
    if(review.contactRange)panel.append(tag('p','타격 후보 구간  '+review.contactRange));
    if(review.window){
     const bar=tag('div','','tools');
     review.window.forEach((f,i)=>{
      const b=tag('button',['‹ 한 장 전','타격 후보','한 장 뒤 ›'][i]);
      b.onclick=()=>{if(!busy&&s===a){stop();seek(f);$('stage').scrollIntoView({block:'nearest'})}};
      bar.append(b);
     });
     panel.append(bar);
    }
    if(review.proofNotes?.length){
     const box=tag('details','','evidence');
     box.append(tag('summary','무릎 · 몸통 회전 · 타격 근거'));
     review.proofNotes.forEach(t=>box.append(tag('p',t)));panel.append(box);
    }
    if(meta.recheckFailed)panel.append(tag('small','확대 확인을 마치지 못해 기본 추정값을 보여 드립니다.'));
    if(a.data.fps>0&&a.data.fps<24)panel.append(tag('small','한 장 간격은 평균 약 '+(1/a.data.fps).toFixed(2)+'초예요. 도약이나 착지가 두 장 사이에 있을 수 있어요.'));
   }
   panel.append(tag('p',cue[2]));
   const tools=tag('div','','tools'),playCut=tag('button','▶ '+review.rows[focus].name+' 다시 보기','primary'),save=tag('button','해설 영상 만들기');
   playCut.onclick=()=>{
    if(busy||s!==a)return;
    stop();zoom=true;$('rate').value='.25';
    const f=review.rows[focus].f;
    seek(frame(a,Math.max(0,sec(a,f)-.48)));a.reviewEnd=frame(a,sec(a,f)+.4);play();
    $('stage').scrollIntoView({block:'start'});
   };
   save.onclick=()=>$('makeFilm').click();
   tools.append(playCut,save);panel.append(tools);
   const strikeFrame=review.frames[4];
   if(strikeFrame!=null&&P(a,strikeFrame)[0]&&meta.balls>=4){
    const arc=tag('button','공 궤적 보기  ·  노랑은 토스, 분홍은 타격 후','arcLink');
    arc.onclick=()=>{if(busy||s!==a)return;stop();zoom=false;selected=review.rows[4];seek(strikeFrame);$('stage').scrollIntoView({block:'start'})};
    panel.append(arc);
   }
   panel.append(tag('small',alt?.shoe?'단일 카메라 추정 · 신발 기준 체공 약 '+(sec(a,alt.land)-sec(a,alt.take)).toFixed(2)+'초':alt?'단일 카메라 추정 · 발이 가려져 머리 높이를 기준으로 삼았어요.':'단일 카메라 추정치 · 점선은 가려진 관절입니다.'));
   if(meta.soles)panel.append(tag('small','신발 아래쪽과 바닥의 간격으로 도약과 착지를 추정했어요. 시간은 영상 재생 기준입니다.'));
   else if(meta.lift)panel.append(tag('small','발목과 골반을 함께 본 추정치입니다. 슬로모션 영상의 시간은 실제 경기 시간과 다릅니다.'));
   if(!review.cues&&!alt&&!meta.turn&&!meta.near&&hit!=null)line('공 접촉 미확인 · 손목 최고점 기준입니다.','small');
   line('내 동작 분석 · '+review.frames.filter(Number.isInteger).length+'개 시점 추정'+(review.frames[3]==null&&review.frames[4]!=null?' · 팔 당기기는 구간 표시':''),'h3');
   line('단계를 누르면 장면이 멈춥니다. 점선은 가림 추정입니다.','small');
   for(const [i,row] of review.rows.entries()){
    const card=tag('div','','phaseCoach');
    const b=tag('button','0'+(i+1)+'  '+row.name+'  ·  '+row.label,'stepLink');
    b.disabled=row.f==null;
    b.onclick=()=>{stop();zoom=true;selected=row;seek(row.f);$('stage').scrollIntoView({block:'start'})};
    const [title,fact,tip]=courtCue(a,review,i);
    const short=tag('button',row.name);short.append(tag('span',row.label));short.disabled=b.disabled;short.onclick=b.onclick;
    strip.append(short);
    card.append(b,tag('b',title,'reviewFound'));
    if(review.cues)card.append(tag('small',row.level+' · '+fact,'observed'));
    card.append(tag('p',tip,'reviewTip'));
    const evidenceText=stageEvidence(a,review,i);
    if(evidenceText)card.append(tag('small',evidenceText,'observed'));
    more(row.name+' · '+row.basis+' / '+row.detail);
    body.append(card);
   }
  }
  body.append(links);body.append(evidence);
  if(review?.cues)more(review.evidence+' · 몸통 길이는 화면 속 양 어깨 중점에서 골반 중점까지이며 실제 거리가 아닙니다.');
  else if(meta.jump)more('공 방향 변화와 발목·골반 경로를 연결한 추정입니다. 손 접촉과 발이 닿은 정확한 프레임은 다를 수 있어요.');
  else if(meta.turn)line('공의 방향이 바뀐 지점을 표시했습니다. 가려진 손의 접촉과 타격 팔은 확인되지 않았습니다.','small');
  else if(hit!=null){
   line((a.data.hand===7?'오른팔':'왼팔')+' 기준 · '+(meta.near?'공과 손목이 가까워진 순간입니다. 실제 접촉은 영상에서 확인하세요.':'공 접촉을 확인하지 못해 손목 최고점을 타격 후보로 표시했습니다.'));
   if(meta.near&&r.offset)more('공 중심은 타격 어깨 기준 '+r.offset+'입니다.');
  }else if(alt){
   more(alt.hit!=null?'공이 내려오다가 방향이 바뀌는 순간을 타격 후보로 잡았습니다. 손과 공의 접촉은 확인되지 않았습니다.':'공의 하강 구간에서 머리가 올라가는 동작이 보입니다. 타격 시점은 확인되지 않았습니다.');
   more('점선은 추정 위치입니다. 무릎 범위는 디딤 전후 양쪽 화면 내각을 모은 값이고, 팔꿈치 윤곽 범위는 여러 후보를 비교한 값입니다. 실제 관절의 회전각과 다를 수 있습니다.','small');
  }else if(meta.set!=null)more('두 손에서 공이 위로 멀어지는 장면입니다. 백토스 목표와 두 영상 비교는 전문가 모드에서 확인하세요.');
  else if(meta.descent==null)line('도약과 착지를 연결하지 못했습니다. 자세가 보이는 구간은 영상에서 확인할 수 있어요. 공격 전후가 한 장면에 담긴 영상을 사용하세요.');
  if(meta.frames<a.n*.65)line('선수 추적이 끊긴 구간이 있습니다. 선수들이 겹치지 않는 짧은 장면으로 다시 시도해 보세요.');
  if(!meta.balls)line('공의 경로를 구분하기 어려워 공 관련 수치는 생략했습니다.','small');
  line('단일 카메라 추정치 · 점선은 가려지거나 불확실한 관절입니다.','small');
 }
 function status(title,note,pct){
  $('autoHeading').textContent=title;$('autoMessage').textContent=note;
  if(pct==null)progress.removeAttribute('value');else progress.value=pct;
 }
 function choose(list,v,task,picture=v){
  const canvas=$('peopleFrame'),ctx=canvas.getContext('2d'),k=Math.min(1,1200/v.videoWidth);
  canvas.width=Math.round(v.videoWidth*k);canvas.height=Math.round(v.videoHeight*k);
  ctx.drawImage(picture,0,0,canvas.width,canvas.height);
  $('people').hidden=false;progress.hidden=true;
  status(isAttack(idx)?'내 번호를 선택하세요':'토스를 올리는 세터를 선택하세요','분석할 선수 한 명만 누르세요.');
  const buttons=$('playerChoices');buttons.replaceChildren();
  return new Promise(resolve=>{
   task.finish=resolve;
   const size=Math.max(14,Math.min(canvas.width,canvas.height)*.05);
   list.sort((a,b)=>a.x-b.x);
   list.forEach((p,i)=>{
    const x=clamp(p.x*k,size,canvas.width-size),y=clamp(p.y*k,size,canvas.height-size);
    ctx.beginPath();ctx.arc(x,y,size,0,2*Math.PI);ctx.fillStyle='#9c244a';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+size*1.3+'px sans-serif';ctx.fillStyle='white';ctx.fillText(i+1,x,y);
    const b=tag('button',(i+1)+'번','primary');b.onclick=()=>resolve(p);buttons.append(b);
   });
   canvas.onclick=e=>{
    const box=canvas.getBoundingClientRect(),z=Math.min(box.width/canvas.width,box.height/canvas.height);
    const x=(e.clientX-box.left-box.width/2)/z+canvas.width/2,y=(e.clientY-box.top-box.height/2)/z+canvas.height/2;
    const d=p=>Math.hypot(x-p.x*k,y-p.y*k),q=list.slice().sort((a,b)=>d(a)-d(b))[0];
    if(d(q)<Math.max(size*1.7,q.radius*k))resolve(q);
   };
  });
 }
 function cancel(){if(job){job.cancelled=true;job.finish?.(null);job.abort?.()}}
 $('abortAuto').onclick=cancel;
 dialog.oncancel=e=>{e.preventDefault();cancel()};
 async function run(a,retry=false,toss=false){
  if((toss?idx!==0&&idx!==1:!simple||!isAttack(idx))||busy||!a.n||a!==s||job)return;
  if(retry&&Object.keys(a.data.points).length&&!confirm('현재 탭의 좌표와 동작 시점을 새 분석으로 바꿀까요? 전문가 모드에서 실행 취소할 수 있습니다.'))return;
  stop();busy=true;
  const task=job={cancelled:false},start=frame(a,a.v.currentTime),original=a.v.onseeked,v=a.v;
  const check=()=>{if(task.cancelled||a!==s)throw Error('cancel')};
  a.issue='';a.detail='';a.previewFailed=false;v.onseeked=null;selected=null;
  $('scanFrame').hidden=true;
  // Reuse the already loaded local blob.
  async function reloadSource(){
    const controller=new AbortController();
    task.abort=()=>controller.abort();
    try{await firstPicture(v,v.src,12000,controller.signal)}
    catch{check();throw Error('seek')}
    finally{task.abort=null}
  }
  let reader,picture=v;
  const skipped=new Set();
  async function scanAt(f){
   check();
   try{
    if(!reader)await moveTo(a,f);
    else{picture=await reader.get(f);a.f=f;return}
   }catch(err){
    check();
    if(!reader&&err.message!=='seek')throw err;
    // A different decoder can recover a failed player without asking for the file again.
    status('영상 읽기 재시도 중',(f+1)+'번째 화면을 별도로 읽고 있습니다.');
    if(!reader&&a.file){
     reader=await FilmSource.open(a,$('stage'),check);
     try{picture=await reader.get(f);a.f=f;return}catch{check()}
    }
    reader?.close();reader=null;picture=v;
    if(!task.recovered&&v.src.startsWith('blob:')){
     task.recovered=true;
     await reloadSource();check();
    }
    await moveTo(a,f);
   }
   // A seeked event may precede presentation of the decoded frame. Drawing
   // immediately can duplicate a previous ball position on a second scan.
   await new Promise(resolve=>{
    const id=requestAnimationFrame(()=>{clearTimeout(limit);resolve()});
    const limit=setTimeout(()=>{cancelAnimationFrame(id);resolve()},80);
   });
   check();a.f=f;
  }
  $('people').hidden=true;progress.hidden=false;
  status('분석 모델 준비 중','영상을 이 기기에서 처리합니다. 처음 실행하면 시간이 조금 걸립니다.');
  // WebKit can stop supplying decoded pixels when the source is outside the viewport.
  $('stage').scrollIntoView({block:'center',behavior:'instant'});
  dialog.showModal();

  let timer,stage='model',finalFrame=start;
  try{
   const model=await Promise.race([getPoseEngine(),new Promise((_,reject)=>{
    task.abort=()=>reject(Error('cancel'));timer=setTimeout(()=>reject(Error('timeout')),90000);
   })]);
   clearTimeout(timer);task.abort=null;check();stage='scan';
   // Decode presentation timestamps identically on first import and repeat.
   // A rotated track stays on the native path, which applies its display matrix.
   if(!toss&&a.data.fps<24&&a.pts&&a.file&&Math.max(v.videoWidth,v.videoHeight)>460&&window.VideoDecoder&&window.EncodedVideoChunk){
    reader=await FilmSource.open(a,$('stage'),check,true);check();
   }
   if(retry&&!reader){
    status('같은 영상에서 다시 분석 중','처음부터 전체 구간을 확인합니다.');
    // WebKit can keep serving the last image after an ended video seeks back.
    if(a.file&&a.pts&&Math.max(v.videoWidth,v.videoHeight)<=460&&window.VideoDecoder&&window.EncodedVideoChunk){
     reader=await FilmSource.open(a,$('stage'),check);check();
    }else if(v.src.startsWith('blob:')||v.src.startsWith('data:')){await reloadSource();check()}
    await scanAt(0);check();
   }
   const w=v.videoWidth,h=v.videoHeight;
   function layer(max){
    const node=document.createElement('canvas'),k=Math.min(1,max/Math.max(w,h));
    node.width=Math.max(1,Math.floor(w*k));node.height=Math.max(1,Math.floor(h*k));
    return {node,k,ctx:node.getContext('2d',{willReadFrequently:true})};
   }
   const large=layer(960),small=layer(640),W=small.node.width,H=small.node.height;
   const monitor=$('scanFrame');monitor.width=W;monitor.height=H;
   const paint=monitor.getContext('2d');
   const frames=[],balls=[];
   let chosen,at=-1;
   const tile=document.createElement('canvas');tile.width=tile.height=352;
   const tileCtx=tile.getContext('2d',{willReadFrequently:true});
   function crop(x,y,side,trim=false,feet=false){
    const l=x-side/2,t=y-side/2;
    tileCtx.fillStyle='#333';tileCtx.fillRect(0,0,352,352);
    tileCtx.drawImage(picture,l,t,side,side,0,0,352,352);
    if(trim&&typeof trim==='object'){
     const b=352*trim.half/side;
     if(trim.top)tileCtx.fillRect(0,0,352,176-352*trim.top/side);
     tileCtx.fillRect(0,0,176-b,352);tileCtx.fillRect(176+b,0,176-b,352);
    }else if(trim)tileCtx.fillRect(0,326,352,26);
    return candidates(model.detect(tile),side,side,feet).map(p=>{
     p.x+=l;p.y+=t;
     for(const [id,q] of Object.entries(p.points)){
      q.x=+(q.x+l).toFixed(1);q.y=+(q.y+t).toFixed(1);
      if(q.x<0||q.x>w||q.y<0||q.y>h)delete p.points[id];
     }
     return p;
    }).filter(p=>p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h&&p.points[1]&&hip(p.points));
   }
   function distinct(list){
    const kept=[];
    for(const p of list.sort((a,b)=>quality(b)-quality(a))){
     if(!kept.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<Math.max(p.radius,q.radius)*1.48))kept.push(p);
    }
    return kept;
   }
   function quality(p){
    const a=p.points,mid=hip(a);
    return Object.values(a).filter(trusted).length+(a[1]&&mid&&mid.y-a[1].y>p.radius?5:0);
   }
   status('선수를 찾고 있습니다','여러 명이 보이면 내 번호를 한 번만 선택하세요.');
   const samples=[...new Set([0,.18,.4,.65,.85].map(r=>Math.floor(r*a.n)))];
   let group=[],rank=-1;
   const background=[];
   const tiled=Math.max(w,h)>460;
   for(const f of samples){
    check();await scanAt(f);check();
    large.ctx.drawImage(picture,0,0,large.node.width,large.node.height);
    small.ctx.drawImage(large.node,0,0,W,H);background.push(small.ctx.getImageData(0,0,W,H).data);
    let options=candidates(model.detect(large.node),w,h);
    if(tiled){
     const side=Math.max(w,h)*.52;
     const nx=Math.ceil(w/(side*.8)),ny=Math.ceil(h/(side*.8));
     for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      check();options.push(...crop((i+.5)*w/nx,(j+.5)*h/ny,side));
      await new Promise(r=>setTimeout(r,0));
     }
     options=distinct(options.filter(p=>quality(p)>=12));
    }
    const score=options.length*25+options.reduce((n,p)=>n+quality(p),0);
    if(score>rank){at=f;group=options;rank=score}
   }
   // A seek can finish without changing the displayed pixels. Re-read
   // the action independently when all the time-separated probes match.
   if(!reader&&background.length>2&&a.file&&a.pts&&window.VideoDecoder&&window.EncodedVideoChunk&&
      background.slice(1).every(pixels=>pixels.every((n,i)=>n===background[0][i]))){
    reader=await FilmSource.open(a,$('stage'),check);check();
   }
   if(group.length>1){
    await scanAt(at);check();
    chosen=await choose(group,v,task,picture);check();
    $('people').hidden=true;progress.hidden=false;
   }
   const detect=AutoMotion.detector(W,H,small.k,background);
   const target=chosen||group[0];
   const focus=tiled&&target&&target.radius<Math.max(w,h)*.105;
   // The player can be suspended while the athlete picker is open.
   // For a forward scan, restart from the sample table after the choice.
   if(chosen&&!focus&&!reader&&a.file&&a.pts&&window.VideoDecoder&&window.EncodedVideoChunk){
    reader=await FilmSource.open(a,$('stage'),check);check();
   }
   const motion=!toss&&target?Rally.stream(W,H,small.k,target.radius,a.data.fps):null;
   const identity=!toss&&target?Rally.lock(target,small.k):null;
   // Follow away from the chosen frame in each direction. Keep coordinates in source space.
   const order=Array.from({length:a.n},(_,i)=>!focus?i:i<a.n-at?at+i:a.n-1-i);
   const trace={};let tracker;
   // Reverse seeks normally restart the decoder at a keyframe. Read a short
   // forward block instead, bounded to 12 MiB of RGBA, and consume it in reverse.
   const reverse=[],chunk=Math.min(12,Math.floor(12*1024*1024/(w*h*4)));
   async function backwards(f){
    if(!reverse.length){
     for(let j=Math.max(0,f-chunk+1);j<=f;j++){
      await scanAt(j);check();
      const tile=document.createElement('canvas');tile.width=w;tile.height=h;
      tile.getContext('2d').drawImage(picture,0,0,w,h);reverse.push(tile);
     }
    }
    picture=reverse.pop();a.f=f;
   }
   let last=target,vx=0,vy=0,missing=0;
   a.f=-1;
   for(const [step,f] of order.entries()){
    check();
    try{if(focus&&f<at&&chunk>=2&&(reverse.length||reader?.direct))await backwards(f);else await scanAt(f)}catch(err){
     reverse.length=0;
     check();
     if(err.message!=='seek'||f===at||skipped.size>=Math.min(3,Math.ceil(a.n*.02)))throw err;
     // A missing image is a gap. Never assign the previous player's pixels to this time.
     skipped.add(f);frames[f]=[];balls[f]=[];missing++;continue;
    }
    check();
    large.ctx.drawImage(picture,0,0,large.node.width,large.node.height);
    small.ctx.drawImage(large.node,0,0,W,H);
    const img=small.ctx.getImageData(0,0,W,H);
    if(f===at-1){last=target;vx=vy=missing=0}
    if(focus&&f===at&&chosen)tracker=Continuity.kit(target,img,small.k);
    if(f===at-1)tracker?.reset();
    motion?.push(f,img.data);
    const pos=tracker?.next(img);if(pos)trace[f]=pos;
    const pred=focus?{x:last.x+vx*(missing+1),y:last.y+vy*(missing+1),radius:last.radius}:null;
    let list=focus?crop(pred.x,pred.y,target.radius*(missing?12:9.6)):candidates(model.detect(large.node),w,h);
    if(focus&&(!chosen&&step%6===0||missing>1||f===at)){
     list=distinct([...list,...(f===at?group:candidates(model.detect(large.node),w,h))]);
    }
    for(const p of list)p.shirt=AutoMotion.shirt(p,img,small.k);
    if(f===at&&focus&&!list.some(q=>Math.hypot(q.x-target.x,q.y-target.y)<target.radius)){
     target.shirt=AutoMotion.shirt(target,img,small.k);list.push(target);
    }
    if(f===at-1)identity?.reset();
    if(focus||f>=at)identity?.update(img,f,list,f===at);
    frames[f]=list;
    balls[f]=detect(img);
    let display=list;
    if(focus){
     const q=closest(list,pred,false);display=q?[q]:[];
     if(q){
      vx=.5*vx+.5*(q.x-last.x)/(missing+1);vy=.5*vy+.5*(q.y-last.y)/(missing+1);
      last=q;missing=0;
     }else missing=Math.min(missing+1,6);
    }
    if(chosen&&f===at&&!chosen.shirt){
     const match=closest(list,chosen,false);
     if(!match)throw Error('missing');
     chosen=match;
    }
    if(!chosen&&list.length>1){
     monitor.hidden=true;at=f;chosen=await choose(list,v,task,picture);check();
     $('people').hidden=true;progress.hidden=false;
    }
    if(step%3===0||step===a.n-1){
     monitor.hidden=false;paint.drawImage(small.node,0,0);
     paint.strokeStyle='#79deff';paint.lineWidth=1.6;
     for(const {points} of display)for(const [l,r] of edges){
      const u=points[l],b=points[r];if(!u||!b)continue;
      paint.beginPath();paint.setLineDash(u.h||b.h?[3,3]:[]);paint.moveTo(u.x*small.k,u.y*small.k);paint.lineTo(b.x*small.k,b.y*small.k);paint.stroke();
     }
     status('선수와 공 추적 중 · '+Math.round((step+1)/a.n*100)+'%',(step+1)+' / '+a.n+' 프레임 · 이 창을 열어 두세요.',100*(step+1)/a.n);
     await new Promise(r=>setTimeout(r,0));
    }
   }
   check();
   if(!chosen){at=AutoMotion.featured(frames);if(at<0)throw Error('missing');chosen=frames[at][0]}
   const draft={...a,scanImage:()=>picture,data:{marks:[],points:{},ref:[],fps:a.data.fps,hand:7}};
   if(motion)balls.patches=motion.frames;
   const meta=(toss?TossScan:AutoMotion).analyze(draft,frames,balls,at,chosen);
   if(toss){
    draft.data.ref=a.data.ref.slice();if(a.data.goal)draft.data.goal=a.data.goal;
    const net=TossScan.antenna(background,W,H,small.k);
    a.netCandidate=!basis(draft)?net:undefined;
    a.tossNote=!meta.balls?'공의 비행 구간을 찾지 못했습니다.':M(draft)[2]==null?'공 경로를 찾았지만 양손에서 떨어지는 순간은 미확인입니다.':
     '릴리스 후보 '+sec(a,M(draft)[2]).toFixed(2)+'초 · '+(M(draft)[4]!=null?'방향 변화 기준 공격 후보 '+sec(a,M(draft)[4]).toFixed(2)+'초':'도착 미확인');
   }
   if(meta.frames<3)throw Error('missing');
   if(!toss&&meta.proxy&&draft.data.apex!=null){
    const first=TossScan.start(draft,balls,draft.data.apex),sets=[];
    if(first!=null)for(let f=first;f<=first+3;f++){
     const b=P(draft,f)[0];if(!b)continue;
     check();await scanAt(f);
     sets[f]=crop(b.x,b.y+chosen.radius*3,chosen.radius*10);
    }
    const release=TossScan.handoff(draft,first,sets);
    if(release!=null)draft.data.release=release;
    meta.balls=Object.values(draft.data.points).filter(q=>q[0]).length;
   }
   if(tracker&&meta.proxy&&!toss){
    status('겹친 선수 다시 구분 중','선택한 선수의 옷 색과 이동 경로를 비교합니다.');
    await Continuity.recover(draft,meta,trace,target,crop,async f=>{check();await scanAt(f);check()},f=>{progress.value=(f+1)/a.n},(q,dir,r)=>{
     small.ctx.drawImage(picture,0,0,W,H);
     return Continuity.armRegion(small.ctx.getImageData(0,0,W,H),background,small.k,q,dir,r);
    },(p,r,hand,spot,prev,near)=>{
     small.ctx.drawImage(picture,0,0,W,H);
     const pixels=small.ctx.getImageData(0,0,W,H);
     if(near)Continuity.reach(pixels,background,small.k,p,r,hand);
     Continuity.legs(pixels,background,small.k,p,r,spot,prev);
    });
    await Continuity.polish(draft,meta,target,background,small,async f=>{check();await scanAt(f);check()});
   }
   // The identity guard deletes suspect joints. Keep the original detector
   // candidates only as seeds for an independent, multi-scale pass.
   const seeds=!toss&&target?frames.map(group=>group.map(q=>({...q,points:{...q.points}}))):[];
   if(identity&&!draft.data.track)Rally.protect(draft,meta,identity.spots,chosen.radius);
   if(!toss&&target){
    meta.scale=target.radius;
    if(meta.frames<a.n*.52&&!meta.proxy){
     status('선수 다시 찾는 중','선택한 장면의 앞뒤를 확대해 몸통과 팔다리 위치를 다시 봅니다.');
     try{await Kinetics.reconnect(draft,meta,at,target,seeds,crop,async f=>{check();await scanAt(f);check()},identity?.spots)}catch(err){check();if(err.message!=='seek')throw err}
    }
    // A head/hip that was lost during crossing may have been restored by
    // the shirt pass. Re-evaluate both flight branches against this player
    // before settling for a wrist-only mark. Use only the existing detections.
    if(balls.patches&&!meta.proxy&&!meta.turn&&!meta.near&&!meta.balls){
     const locked=new Map(Object.entries(draft.data.points).map(([i,points])=>[+i,{points}]));
     Rally.rescue(draft,locked,meta,balls.patches,target.radius,false);
    }
    Precision.append(draft,meta,balls.patches,target.radius);
    if(meta.lift||draft.data.zones){
     status('도약과 착지 다시 확인 중','신발과 바닥의 경계, 가려진 관절을 비교합니다.');
     await Precision.refine(draft,meta,identity?.spots,target.radius,crop,async f=>{check();await scanAt(f);check()},background,small);
    }
   }
   if(!toss&&target)Replay.recover(draft,meta,balls.patches,frames,target.radius);
   if(!toss&&target&&meta.bend!=null&&M(draft)[4]==null){
    status('공격자 다시 확인 중','공의 방향을 바꾼 장면에서 골반과 두 발의 경로를 다시 확인합니다.',0);
    try{
     await Jump.scan(draft,meta,target.radius,crop,async f=>{check();await scanAt(f);check()},v=>{progress.value=v});
    }catch(err){check();if(err.message!=='seek')throw err}
   }
   if(!toss&&target&&!meta.proxy){
    const seed=Kinetics.candidate(draft,meta,seeds,identity?.spots);
    if(seed&&!meta.jump&&!meta.near&&(!meta.turn)&&(M(draft)[2]==null||seed.f<M(draft)[2]||seed.f>M(draft)[5])){
     status('공과 별도로 점프 확인 중','도약 전후를 확대해 같은 선수의 발목과 골반을 비교합니다.',0);
     try{
      await Jump.scan(draft,meta,target.radius,crop,async f=>{check();await scanAt(f);check()},v=>{progress.value=v},seed);
     }catch(err){check();if(err.message!=='seek')throw err}
    }
    Kinetics.finish(draft,meta,identity?.spots);
   }
   if(!toss&&target)Replay.audit(draft,meta,balls.patches,seeds,target.radius);
   if(!toss&&target&&typeof Evidence!=='undefined'&&Math.max(w,h)>460){
    status('동작을 한 번 더 확인 중','같은 선수의 팔과 다리를 확대해 전후 장면과 비교합니다.',0);
    try{
     await Evidence.refine({...draft,data:{...draft.data,auto:meta}},async f=>{check();await scanAt(f);check()},()=>picture,check,v=>{progress.value=v});
    }catch(err){check();meta.recheckFailed=true}
   }
   const resultFrame=M(draft)[4]??meta.proxy?.hit??meta.bodyPeak??meta.descent??meta.proxy?.peak??M(draft)[2]??meta.set??at;
   // Do not discard completed measurements just because preview seeking failed.
   reader?.close();reader=null;
   try{await moveTo(a,resultFrame)}catch(err){
    if(err.message!=='seek')throw err;
    a.f=frame(a,v.currentTime);a.previewFailed=true;
   }
   check();
   if(skipped.size)meta.skipped=skipped.size;
   checkpoint();a.data=draft.data;a.data.auto=meta;
   a.loop=null;contactTarget=null;aiming=false;zoom=false;
   a.anchor={x:chosen.x,y:chosen.y,f:at};
   finalFrame=resultFrame;
   if(!toss&&(meta.proxy||M(a)[2]!=null||M(a)[4]!=null))zoom=true;
   preview=-1;showOverlays=true;
  }catch(e){
   const issue=e.message==='seek'?'영상 이동을 완료하지 못했습니다':e.message==='cancel'?'분석을 중단했습니다':e.message==='missing'?'선수를 찾지 못했습니다':stage==='model'?'분석 모델을 열지 못했습니다':'영상을 분석하지 못했습니다';
   a.issue=issue;
   a.detail=e.message==='seek'?'원본 화면을 읽지 못했어요. 현재 영상을 유지했습니다. 다시 시도해도 멈추면 H.264 MP4 사본을 열어 주세요.':e.message==='cancel'?'영상을 유지했습니다. 원할 때 다시 분석하세요.':e.message==='missing'?'선수 몸통이 크게 보이는 영상을 사용하거나 전문가 모드에서 선수를 선택하세요.':stage==='model'?'인터넷 연결과 브라우저를 확인한 뒤 다시 시도하세요.':'짧은 H.264 MP4 영상으로 다시 시도하세요.';
  }finally{
   reader?.close();
   if(a.issue&&a===s)try{await moveTo(a,finalFrame)}catch{a.f=frame(a,v.currentTime)}
   clearTimeout(timer);job=null;busy=false;v.onseeked=original;
   $('peopleFrame').onclick=null;$('peopleFrame').width=1;$('playerChoices').replaceChildren();
   $('scanFrame').width=1;$('scanFrame').hidden=true;
   dialog.close();refresh();
   if(innerWidth<901)(!$('takeaway').hidden?$('takeaway'):a.issue&&simple?$('autoCard'):$('stage')).scrollIntoView({block:'start'});
  }
 }
 $('expertMode').onclick=$('autoExpert').onclick=()=>mode(false);
 $('simpleMode').onclick=()=>mode(true);
 $('scanToss').onclick=()=>run(s,true,true);
 $('applyNet').onclick=()=>{if(!busy&&s.netCandidate&&confirm('영상의 안테나와 네트 교차점을 기준으로 자동 추정한 축을 적용할까요? 적용 후 기준점 위치를 확인하세요.')){checkpoint();s.data.ref=s.netCandidate;s.netCandidate=null;$('edit').open=true;refresh()}};
 $('autoRetry').onclick=()=>run(s,true);
 $('autoReport').onclick=openReport;
 $('empty').addEventListener('click',e=>{if(simple&&!s.n&&!e.target.closest('button,label,input'))$('file').click()});
 document.body.classList.add('simple');render();
 return {open:a=>run(a),expert:()=>mode(false),simple:()=>simple,review:a=>current?.clip===a?current.review:null,frames:a=>current?.clip===a?current.review?.frames:null,render,cue};
})();
draw();

// Use the same local file controls for both inputs, retaining the first analysis.
(()=>{
 const type=$('pairType'),go=$('pairGo'),box=$('pairDelta');
 function data(a){
  const m=a.data.auto?.proxy?comparisonMarks(a):a.data.marks;
  if(!a.n||![2,4,5].every(i=>Number.isInteger(m[i]))||!(m[2]<m[4]&&m[4]<m[5]))return;
  return {m,hit:sec(a,m[4]),pre:sec(a,m[4])-sec(a,m[2]),post:sec(a,m[5])-sec(a,m[4])};
 }
 function choose(i){
  if(busy||rec?.state==='recording')return;
  tab(i);$('simpleMode').click();
 }
 $('beforeClip').onclick=()=>choose(2);$('afterClip').onclick=()=>choose(4);
 go.onclick=()=>{if(busy||go.disabled)return;quickAnalyze.expert();tab(5);seek(twoViews()?1000*viewSpan(2)/(viewSpan(2)+viewSpan(5)):500)};
 type.onchange=()=>{if(busy)return;stop();if(idx===5)seek(twoViews()&&ready()?1000*viewSpan(2)/(viewSpan(2)+viewSpan(5)):500);refresh()};
 window.updatePair=()=>{
  const views=type.value==='views',aa=[clips[2],clips[4]],d=aa.map(data),approx=aa.some(a=>a.data.auto?.proxy);
  const names=views?['카메라 1','카메라 2']:['이전','이후'];
  for(const [i,id] of ['beforeClip','afterClip'].entries()){
   $(id).textContent='AB'[i]+' · '+names[i]+(d[i]?' ✓':'');
   $(id).classList.toggle('primary',idx===aa[i].i);
  }
  go.disabled=!d.every(Boolean)||busy;
  $('pairHint').textContent='A와 B를 차례로 눌러 각 영상을 기기에서 여세요. '+aa.map((a,i)=>'AB'[i]+' · '+(a.name||'대기 중')+(a.n&&!d[i]?' (시점 확인 필요)':'')).join(' / ');
  box.replaceChildren();
  if(idx!==5||!d.every(Boolean))return;
  $('pairLab').open=true;
  const note=t=>{const p=document.createElement('p');p.className='note';p.textContent=t;box.append(p)};
  const [a,b]=d,delta=(x,y)=>{const n=Math.round((y-x)*1000);return (n>0?'+':'')+n+' ms'};
  if(approx)note('신발 하단을 찾으면 신발 기준, 찾지 못하면 머리의 상승과 하강 기준입니다. 실제 체공시간과 다를 수 있습니다.');
  note('타격 후보  A '+a.hit.toFixed(3)+'초  /  B '+b.hit.toFixed(3)+'초');
  if(views){
   note('타격을 맞추고 공통 구간을 같은 속도로 재생합니다. 두 시점의 차이는 3D 회전각으로 환산하지 않습니다.');
   const gap=Math.abs(a.pre-b.pre);
   note('상승 시작 판정 차이 '+Math.round(gap*1000)+' ms · 종료 판정 차이 '+Math.round(Math.abs(a.post-b.post)*1000)+' ms. '+(gap>.08?'발이 더 잘 보이는 영상에서 시작 시점을 확인하세요.':'두 각도에서 손과 공이 만나는 프레임을 대조하세요.'));
   for(const [label,keys] of [['팔꿈치',[a,b].map((_,i)=>aa[i].data.hand)],['왼 무릎',[12,12]],['오른 무릎',[13,13]]]){
    const valid=aa.map((clip,i)=>{const k=keys[i],p=P(clip,d[i].m[4]);return [k,k-2,k-4].every(j=>trusted(p[j]))});
    if(valid[0]!==valid[1])note(label+' 확인 권장 · 카메라 '+(valid[0]?1:2)+'에서 타격 시점의 세 관절이 보입니다.');
   }
  }else{
   note('이후 − 이전  /  시작 → 타격 '+delta(a.pre,b.pre)+' · 타격 → 종료 '+delta(a.post,b.post)+' · 전체 '+delta(a.pre+a.post,b.pre+b.post));
   const n=Math.round(100*(b.pre/(b.pre+b.post)-a.pre/(a.pre+a.post)));
   note('전체 동작 중 타격 비율이 '+(n===0?'같습니다.':Math.abs(n)+'%p '+(n>0?'뒤로':'앞으로')+' 이동했습니다.')+' 토스 높이와 촬영 조건도 함께 확인하세요.');
  }
  const tools=$('syncTools');
  tools.querySelector('p').textContent=views?'공통 구간 · 타격 기준 실시간 동기화':'시작 · 타격 · 종료를 0 · 50 · 100%에 맞춥니다. 구간별 속도가 다릅니다.';
  tools.querySelector('[data-sync="0"]').textContent=views||approx?'시작':'도약';
  tools.querySelector('[data-sync="1000"]').textContent=views||approx?'종료':'착지';
 };
 updatePair();
})();
