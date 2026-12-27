'use strict';
const signedMs=v=>v==null?'—':(v>0?'+':'')+v+' ms';
const peakNames=['골반','어깨','팔꿈치','손목'],seriesColors=[blue,pink,yellow,green];
function compareStudio(a){
 const t=Lab.timing(a),c=Lab.chain(a);
 return [t.jump,t.relative,t.flight,c.turn,c.arm].map(signedMs);
}
let studioData=null;
function jumpStudio(f){
 if(busy||cmp()||f==null)return;
 stop();seek(f);$('stage').scrollIntoView?.({block:'nearest'});
}
function studioCursor(){
 const c=studioData;
 if(!c||!isAttack(idx)||!s.n)return;
 const row=c.rows[s.f-c.start];
 $('axisNow').textContent=row?.sep!=null?'현재 '+(c.depth?'추정 회전':'기울기')+' 차이 '+Math.round(Math.abs(row.sep))+'° · 팔꿈치 '+(row.elbow==null?'—':row.elbow+'°'):'';
 if(row?.bDelta!=null&&row.hDelta!=null)$('axisNow').textContent+=' · 시작 대비 어깨 '+row.bDelta+'° / 골반 '+row.hDelta+'°';
 if($('motionChart').hidden)return;
 const pen=$('motionChart').getContext('2d');
 const x=t=>55+795*(t-c.rows[0].t)/(c.rows.at(-1).t-c.rows[0].t);
 pen.clearRect(0,0,900,260);
 for(let i=0;i<=2;i++){
  const y=206-i*88;line(pen,{x:55,y},{x:850,y},'#383943',2);text(pen,i*50+'',4,y+6,white,20);
 }
 for(let j=0;j<4;j++){
  const max=Math.max(...c.rows.map(q=>q.rates[j]||0));
  if(max<1)continue;
  let prev;
  for(const row of c.rows){
   const p=row.rates[j]!=null?{x:x(row.t),y:206-176*row.rates[j]/max}:null;
   if(p&&prev)line(pen,prev,p,seriesColors[j],4);
   if(p&&c.peaks.some(q=>q.j===j&&q.f===row.f))dot(pen,p,7,seriesColors[j]);
   prev=p;
  }
 }
 if(row)line(pen,{x:x(row.t),y:10},{x:x(row.t),y:210},white,2,true);
 text(pen,signedMs(Lab.lag(s,c.hit,c.start)),55,242,white,22);
 text(pen,'타격 0 ms',748,242,white,22);
}
$('motionChart').onclick=e=>{
 const c=studioData,r=$('motionChart').getBoundingClientRect();
 const t=clamp(((e.clientX-r.left)/r.width*900-55)/795,0,1);
 jumpStudio(frame(s,sec(s,c.start)+t*(sec(s,c.hit)-sec(s,c.start))));
};
function beat(f,title,value,col=white){
 return '<button data-jump="'+f+'"><b style="color:'+col+'">'+title+'</b><small>'+value+'</small></button>';
}
$('studio').onclick=e=>{
 const button=e.target.closest('button[data-jump]');if(button)jumpStudio(+button.dataset.jump);
};
function renderStudio(){
 studioData=null;
 $('scanState').textContent='';
 $('studio').hidden=!isAttack(idx)||!s.n;
 if($('studio').hidden){$('scanState').textContent='';return}
 const c=studioData=Lab.chain(s),t=Lab.timing(s),m=M(s),d=s.data;
 const events=[[d.release,'릴리스'],[m[0],'출발'],[m[1],'발 디딤'],[m[2],'도약'],[d.apex??t.top,d.apex!=null?'공 정점':'공 정점 추정'],[m[3],'팔 당김'],[m[4],'타격']];
 $('events').innerHTML=events.filter(([f])=>f!=null).sort((u,v)=>u[0]-v[0])
  .map(([f,label])=>beat(f,label,t.release!=null?signedMs(Lab.lag(s,t.release,f)):fmt(sec(s,f)),label==='도약'?blue:label==='타격'?pink:white)).join('');
 $('syncReadout').textContent=t.invalid?'릴리스 → 공 정점 → 타격 순서를 확인하세요.':
  [t.release!=null?'릴리스 기준':'영상 시각 기준',t.relative==null?'공 정점 미확인':'공 정점 대비 도약 '+signedMs(t.relative),
   t.percent!=null?'토스 비행의 '+t.percent+'%에서 도약':'',t.finish!=null?'공 정점 → 타격 '+t.finish+' ms':''].filter(Boolean).join(' · ');
 $('axisNote').textContent=!c.rows.length?'발 디딤과 타격을 지정하고 그 사이의 양쪽 어깨·골반과 타격 팔을 추적하세요.':
  (c.depth?'AI 깊이로 추정한 수평 회전':'2D 기울기만 표시 · 회전 추정은 관절 분석을 다시 실행하세요.')+
  ' · 타격 대비 속도 정점 순서입니다. 가림, 누락 또는 불분명한 정점은 제외합니다.';
 if(c.bRange!=null&&c.hRange!=null)$('axisNote').textContent+=' 구간 내 '+(c.depth?'추정 회전':'화면 기울기')+' 범위는 어깨 '+c.bRange+'°, 골반 '+c.hRange+'°입니다.';
 $('peaks').innerHTML=c.peaks.map(q=>beat(q.f,peakNames[q.j],signedMs(q.ms)+'<br>'+q.rate+(q.j===3?' px/s':' °/s'),seriesColors[q.j])).join('')+
  (c.max==null?'':beat(c.maxFrame,'최대 각도 차',c.max+'°'));
 $('chartKey').hidden=$('motionChart').hidden=!c.rows.some(q=>q.rates.some(v=>v>0));
 const steps=d.steps||[],b=Lab.steps(s);
 $('footEvents').innerHTML=steps.map(({k,f})=>beat(f,k===12?'왼발':'오른발',fmt(sec(s,f)))).join('');
 $('stepReadout').textContent=b?b.map((q,i)=>(i?'마지막':'직전')+' '+q.ms+' ms / '+q.px+' px').join(' · ')+' · 화면 가로 간격, 접지 위치 확인 필요':
  steps.length===3?'도움닫기 구간과 발목 좌표를 확인하세요.':'좌우 교대로 세 번 기록하면 두 걸음의 차이가 표시됩니다.';
 $('drill').innerHTML=Lab.training(s,c,t,b).map(t=>'<p>'+t+'</p>').join('');
 const hit=Focus.contact(s);
 $('radius').value=d.radius??'';
 $('showHit').disabled=$('applyHit').disabled=!hit;
 $('clearHands').disabled=!Object.keys(d.hands||{}).length;
 $('hitReadout').textContent='손 추정 '+Object.keys(d.hands||{}).length+'프레임 · '+(hit?
  '후보 '+fmt(sec(s,hit.f))+' · 공 중심과 '+hit.source+' 간격 '+hit.d+' px. 영상을 보고 접촉 여부를 확인하세요.':
  '도약 또는 타격을 지정하고 공이 손에 접근하는 시점 전후의 공 중심과 팔을 연속 표시하세요.');
}
function editStudio(fn){
 if(busy||!s.n||!isAttack(idx))return;
 stop();checkpoint();fn(s.data);$('scanState').textContent='';refresh();
}
$('setRelease').onclick=()=>editStudio(d=>d.release=s.f);
$('setTop').onclick=()=>editStudio(d=>d.apex=s.f);
$('autoTop').onclick=()=>editStudio(d=>delete d.apex);
$('resetSet').onclick=()=>editStudio(d=>{delete d.release;delete d.apex});
$('linkSet').onclick=()=>{
 const a=clips[+$('setSource').value],l=M(a)[2],r=M(a)[4],hit=M(s)[4];
 if(!a.file||!s.file||a.name!==s.name||a.file.size!==s.file.size||a.v.videoWidth!==s.v.videoWidth||
  a.v.videoHeight!==s.v.videoHeight||Math.abs(a.v.duration-s.v.duration)>.001||s.n!==a.n||
  a.data.fps!==s.data.fps||!!a.pts!==!!s.pts||a.pts?.some((t,i)=>Math.abs(t-s.pts[i])>.0001))
  return say('같은 원본과 프레임 시간이 필요합니다. 다른 탭에서 같은 영상 불러오기를 이용하세요.');
 if(l==null||!(r>l)||r-l>18000||hit!=null&&hit!==r)return say('토스 릴리스와 공 도착을 지정하고 도착과 타격 프레임을 맞추세요.');
 if(!confirm('같은 공격 장면인지 확인하세요. 릴리스를 연결하고 비어 있는 공 좌표만 복사합니다.'))return;
 editStudio(d=>{
  d.release=l;delete d.apex;
  for(let f=l;f<=r;f++)if(trusted(P(a,f)[0]))(d.points[f]??={})[0]??={...P(a,f)[0]};
 });
 say(hit==null?'공 좌표를 복사했습니다. 공격 타격을 별도로 지정하세요.':'토스 시점과 공 좌표를 복사했습니다.');
};
$('resetSteps').onclick=()=>editStudio(d=>delete d.steps);
$('guessSteps').onclick=()=>{
 const seq=Lab.feet(s);
 if(!seq.length)return say('발목이 지면에 닿는 세 시점을 직접 표시하세요.');
 if(s.data.steps?.length&&!confirm('기존 발 디딤을 후보 세 개로 바꿀까요?'))return;
 editStudio(d=>d.steps=seq);say('세 후보를 차례로 눌러 확인하세요.');
};
for(const [id,k] of [['leftStep',12],['rightStep',13]])$(id).onclick=()=>{
 const list=s.data.steps||[],last=list.at(-1);
 if(!trusted(P(s,s.f)[k]))return say('현재 장면에서 해당 발목을 먼저 표시하세요.');
 if(list.length>=3||last&&(last.k===k||s.f<=last.f)||s.f<(M(s)[0]??0)||s.f>(M(s)[2]??s.n-1))
  return say('도움닫기부터 도약 사이에 양발을 번갈아 세 번 기록하세요.');
 editStudio(d=>(d.steps??=[]).push({k,f:s.f}));
};
$('detailHand').ontoggle=()=>{if(!busy)draw()};
$('radius').onchange=()=>{
 const r=+$('radius').value;
 if(!Number.isInteger(r)||r<10||r>500){$('radius').value=s.data.radius??'';return say('반지름은 10~500 px로 입력하세요.')}
 editStudio(d=>d.radius=r);
};
$('clearHands').onclick=()=>editStudio(d=>delete d.hands);
$('showHit').onclick=()=>jumpStudio(Focus.contact(s)?.f);
$('applyHit').onclick=()=>{
 const h=Focus.contact(s);
 if(!h||busy)return;
 if(s.f!==h.f){jumpStudio(h.f);return say('후보를 확인한 뒤 다시 눌러 지정하세요.')}
 if(M(s)[4]!=null&&M(s)[4]!==h.f&&!confirm('타격 시점을 바꾸면 직접 표시한 접촉점과 회전 구간이 초기화됩니다. 바꿀까요?'))return;
 mark(4);
};

// Coordinate-only sandbox. Nothing in this view is written to clips or history.
function demoMotion(){
 const a=blank(2),take=+$('demoJump').value,turn=+$('demoTurn').value;
 a.n=91;a.data.fps=100;a.data.release=0;a.data.marks=[0,24,take,54,80,90];
 const pulse=(f,c,width)=>1/(1+Math.exp((c-f)/width));
 for(let f=0;f<=80;f++){
  const p=a.data.points[f]={0:{x:60+f*5,y:35+.1*(f-45)**2}};
  for(const [k,mid] of [[8,50],[2,50+turn]]){
   const rad=pulse(f,mid,3)*1.35;
   p[k]={x:100,y:300+k*10,world:[0,0,0]};
   p[k+1]={x:200,y:300+k*10,world:[.3*Math.cos(rad),0,.3*Math.sin(rad)]};
  }
  const e=(80+90*pulse(f,65,2))*Math.PI/180,r=50+90*pulse(f,74,1.2);
  p[5]={x:200,y:260};p[7]={x:200+r*Math.sin(e),y:260+r*Math.cos(e)};
 }
 const c=Lab.chain(a),t=Lab.timing(a);
 $('demoJumpLabel').textContent=signedMs(t.relative);
 $('demoTurnLabel').textContent=signedMs(c.turn);
 $('demoPeaks').innerHTML=c.peaks.map(q=>'<div><b style="color:'+seriesColors[q.j]+'">'+peakNames[q.j]+'</b><small>'+signedMs(q.ms)+'</small></div>').join('');
 const pen=$('demoChart').getContext('2d'),X=f=>65+8.5*f;
 pen.clearRect(0,0,800,320);
 for(const [f,label,col] of [[0,'릴리스',white],[t.top,'공 정점',yellow],[80,'타격',white]]){
  line(pen,{x:X(f),y:48},{x:X(f),y:277},'#555768',2,true);
  text(pen,label,X(f)-31,32,col,24);
 }
 const ball=f=>({x:X(f),y:62+.075*(f-45)**2});
 for(let f=1;f<=80;f++)line(pen,ball(f-1),ball(f),yellow,4);
 dot(pen,ball(t.top),8,yellow);dot(pen,ball(take),9,blue);
 line(pen,ball(take),{x:X(take),y:217},blue,3,true);
 text(pen,'도약',X(take)-24,246,blue,24);
 line(pen,{x:X(0),y:276},{x:X(80),y:276},'#555768',2);
 for(const q of c.peaks)dot(pen,{x:X(q.f),y:276},9,seriesColors[q.j]);
 text(pen,'0',X(0)-4,307,white,19);text(pen,'800 ms',X(80)-55,307,white,19);
 $('demoInsight').textContent='릴리스 후 '+t.jump+' ms에 도약해 '+(t.flight-t.jump)+' ms 뒤에 타격합니다. '+
  (Math.abs(c.turn)<=10?'골반과 어깨 정점이 한 프레임 이내입니다.':(c.turn>0?'골반':'어깨')+'의 회전 속도가 '+Math.abs(c.turn)+' ms 먼저 정점에 이릅니다.');
}
$('demoJump').oninput=$('demoTurn').oninput=demoMotion;
$('openDemo').onclick=()=>{
 if(busy)return;
 stop();demoMotion();$('demoSheet').showModal();
};
