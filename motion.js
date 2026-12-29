'use strict';
// Never treat a hidden, weak or interpolated point as a measurement.
const trusted=p=>!!p&&!p.h&&!p.filled&&(p.quality==null||p.quality>=65);
const showTime=n=>n==null?'—':n.toFixed(3)+'초';
function patchQuality(A,B,x,y,bx,by,r,width){
 let error=0,n=0,lo=255,hi=0;
 for(let dy=-r;dy<=r;dy+=2)for(let dx=-r;dx<=r;dx+=2){
  const a=((y+dy)*width+x+dx)*4,b=((by+dy)*width+bx+dx)*4;
  const brightness=(A[a]+A[a+1]+A[a+2])/3;
  lo=Math.min(lo,brightness);hi=Math.max(hi,brightness);
  for(let j=0;j<3;j++){error+=Math.abs(A[a+j]-B[b+j]);n++}
 }
 return Math.round(100*Math.min(1,(hi-lo)/45)*clamp(1-error/n/65,0,1));
}
function correctionRange(a){
 let l=a.f-1,r=a.f+1;
 if(P(a,a.f)[0])return;
 while(l>=0&&a.f-l<=5&&!P(a,l)[0])l--;
 while(r<a.n&&r-a.f<=5&&!P(a,r)[0])r++;
 const p=P(a,l)[0],q=P(a,r)[0];
 if(r-l>6||!trusted(p)||!trusted(q)||sec(a,r)<=sec(a,l)||sec(a,r)-sec(a,l)>.25)return;
 if(isAttack(a.i)&&M(a)[4]>l&&M(a)[4]<r)return;
 return {l,r,p,q};
}
function fillGap(){
 if(busy||cmp()||!s.n)return;
 const range=correctionRange(s);
 if(!range)return say('두 확실한 점 사이 빈 프레임을 선택하세요. 가림이나 타격을 가로질러 보간할 수 없습니다.');
 const {l,r,p,q}=range;stop();checkpoint();
 for(let f=l+1;f<r;f++){
  const t=(sec(s,f)-sec(s,l))/(sec(s,r)-sec(s,l));
  (s.data.points[f]??={})[0]={x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y),a:true,filled:true};
 }
 refresh();say((r-l-1)+'개를 직선 보간했습니다. 직접 확인 전에는 측정에서 제외됩니다.');
}
function ballIssues(a){
 const frames=Object.keys(a.data.points).map(Number).filter(f=>P(a,f)[0]).sort((x,y)=>x-y);
 const issues=[];
 for(const [i,f] of frames.entries()){
  if(i&&f-frames[i-1]>1)issues.push(frames[i-1]+1);
  if(!trusted(P(a,f)[0]))issues.push(f);
 }
 return issues;
}
function editBall(){
 if(busy||cmp()||!s.n)return;
 stop();contactTarget=null;aiming=false;showOverlays=true;$('edit').open=true;$('point').value='0';
 $('occluded').checked=false;refreshAI();help();$('stage').scrollIntoView?.({block:'center'});
}
$('manualBall').onclick=editBall;
$('fixGap').onclick=fillGap;
$('undoBall').onclick=()=>$('undo').click();
$('followBall').onclick=()=>{
 if(!trusted(P(s,s.f)[0]))return say('현재 프레임에서 공 중심을 직접 지정하세요.');
 return trackPoints(true);
};
$('weakBall').onclick=()=>{
 if(busy||cmp())return;
 const issues=ballIssues(s);
 if(!issues.length)return say('표시한 공 사이에 누락이나 낮은 일치도가 없습니다.');
 stop();seek(issues.find(f=>f>s.f)??issues[0]);editBall();
};
function drawBallStatus(){
 if(!contactMode())contactTarget=null;
 $('setContact').textContent=contactMode()?'접촉점 선택 취소':'접촉점 찍기';
 if(cmp()||!s.n)return;
 const p=P(s,s.f)[0];
 $('ballSource').textContent=!p?'현재 프레임 미지정':p.h?'가림':p.filled?'보간 · 확인 필요':
  p.quality!=null?'일치도 '+p.quality+'/100'+(trusted(p)?'':' · 확인 필요'):p.a?'자동 추정':'직접 지정';
 $('fixGap').disabled=!correctionRange(s);
}
// A and B share the same progress. For attacks the hit is the middle anchor.
const pair=()=>idx===5?[clips[2],clips[4]]:clips.slice(0,2);
function comparisonMarks(a){
 const p=a.data.auto.proxy,m=a.data.marks.slice();
 m[2]??=p.take;m[4]??=p.hit;m[5]??=p.land;return m;
}
function twoViews(){return idx===5&&$('pairType')?.value==='views'}
function viewSpan(i){return Math.min(...pair().map(a=>Math.abs(sec(a,M(a)[i])-sec(a,M(a)[4]))))}
function syncFrame(a,u){
 if(twoViews())return frame(a,sec(a,M(a)[4])-viewSpan(2)+u*(viewSpan(2)+viewSpan(5)));
 const [,,start,,hit,end]=M(a);
 const t=idx!==5?sec(a,start)+span(a,2,4)*u:
  u<=.5?sec(a,start)+span(a,2,4)*2*u:sec(a,hit)+span(a,4,5)*(2*u-1);
 return frame(a,t);
}
function syncPosition(a,f){
 if(twoViews())return (sec(a,f)-sec(a,M(a)[4])+viewSpan(2))/(viewSpan(2)+viewSpan(5));
 const [,,start,,hit]=M(a);
 const x=(sec(a,f)-sec(a,start))/span(a,2,4);
 return idx!==5?x:f<=hit?x/2:.5+.5*(sec(a,f)-sec(a,hit))/span(a,4,5);
}
function syncGraph(){
 $('graphHead').textContent='타격 전후 골반 변화';
 $('graphUnit').textContent='도약 기준 · 화면 높이 대비 %';
 $('graphNote').textContent='하늘색 A · 분홍색 B  /  거리와 촬영 구도가 다르면 변화의 시점만 비교하세요.';
 gc.clearRect(0,0,1000,200);
 if(!ready()){text(gc,'두 영상에서 도약·타격·착지를 지정하세요.',45,100,white,27);return}
 const sets=pair().map(a=>{
  const start=M(a)[2],end=M(a)[5],h=hip(P(a,start));
  if(!trusted(h)||end-start>1800)return [];
  return Array.from({length:end-start+1},(_,i)=>{
   const f=start+i,p=hip(P(a,f));
   return trusted(p)?{x:80+840*syncPosition(a,f),v:100*(h.y-p.y)/a.v.videoHeight}:null;
  });
 });
 const vals=sets.flat().filter(Boolean).map(p=>p.v);
 const lo=Math.min(0,...vals),hi=Math.max(1,...vals);
 const xy=q=>({x:q.x,y:145-120*(q.v-lo)/(hi-lo)});
 line(gc,{x:80,y:145},{x:920,y:145},'#424656',2);
 const hitX=twoViews()?80+840*viewSpan(2)/(viewSpan(2)+viewSpan(5)):500;
 line(gc,{x:hitX,y:18},{x:hitX,y:155},'#9aa1af',2,true);
 text(gc,hi.toFixed(1),0,33,white,18);text(gc,lo.toFixed(1),0,148,white,18);
 (twoViews()?['시작','타격','종료']:['도약','타격','착지']).forEach((label,i)=>text(gc,label,i===1?hitX-23:57+i*420,187,white,23));
 sets.forEach((arr,i)=>arr.forEach((q,j)=>{
  if(q&&arr[j-1]&&q.x<=920&&arr[j-1].x>=80)line(gc,xy(arr[j-1]),xy(q),i?pink:blue,4);
 }));
 if(!vals.length)text(gc,'도약부터 양쪽 골반 좌표가 필요합니다.',135,93,white,26);
 const x=80+840*progress;line(gc,{x,y:10},{x,y:150},yellow,3);
 chartRange(80,920,0,1,x=>x*1000);
}
function compareStats(){
 const rows=pair().map(a=>{
   const m=spikeReview.metrics(a),r=strike(a);
   return [showTime(span(a,2,5)),showTime(span(a,2,4)),showTime(span(a,4,5)),m.elbow,
    m.delay==null?'—':Math.round(m.delay*1000)+' ms',r.kph!=null?r.speed:'—',r.angle||'—',...compareStudio(a)];
 });
 return '<table class="duelTable"><thead><tr><th>지표</th><th>A</th><th>B</th></tr></thead><tbody>'+
 [(pair().some(a=>a.data.auto?.proxy)?'상승~하강 추정':'체공'),'시작 → 타격','타격 → 종료','팔꿈치','정점 대비 타격','공 속도','비행각','릴리스 → 도약','공 정점 대비 도약','릴리스 → 타격','골반 → 어깨 정점','팔꿈치 → 손목 정점'].map((name,i)=>
 '<tr><td>'+name+'</td><td>'+rows[0][i]+'</td><td>'+rows[1][i]+'</td></tr>').join('')+'</tbody></table>';
}
$('attackA').onclick=()=>tab(2);$('attackB').onclick=()=>tab(4);$('duel').onclick=()=>tab(5);
$('syncTools').onclick=e=>{
 const v=e.target.dataset.sync;
 if(v!=null&&ready()&&idx===5){stop();seek(twoViews()&&+v===500?1000*viewSpan(2)/(viewSpan(2)+viewSpan(5)):+v)}
};
function calibrated(a){
 if(!a.data.confirmed||!basis(a))return;
 const [o,v,u]=a.data.ref;
 const ux=u.x-o.x,uy=u.y-o.y,vx=v.x-o.x,vy=v.y-o.y;
 const l=Math.hypot(ux,uy),h=Math.hypot(vx,vy);
 if(l<12||h<10||Math.abs(ux*vy-uy*vx)<.35*l*h||vy>=0)return;
 return basis(a);
}
// Linear fit of the first outbound samples. This is a short-window projected velocity.
function strike(a){
 const hit=M(a)[4],b=calibrated(a),out={};
 if(hit==null)return {...out,note:'먼저 타격 장면을 지정하세요.'};
 const p=P(a,hit),ball=p[0],k=a.data.hand,shoulder=p[k-4];
 if(trusted(ball)){
  if(b)out.net=Math.round(b.real(ball).y*100);
  if(trusted(shoulder)){
   const dx=Math.round(ball.x-shoulder.x),dy=Math.round(shoulder.y-ball.y);
   out.offset=(dx<0?'왼쪽 ':dx>0?'오른쪽 ':'수평 ')+Math.abs(dx)+' px · '+(dy<0?'아래 ':'위 ')+Math.abs(dy)+' px';
  }
  if(trusted(p[k]))out.wristGap=Math.round(Math.hypot(ball.x-p[k].x,ball.y-p[k].y));
 }
 const samples=[];
 for(let f=hit+1;f<a.n&&f<=hit+8;f++){
  const t=sec(a,f)-sec(a,hit),q=P(a,f)[0];
  if(!trusted(q)||t>.150001||t<=(samples.at(-1)?.t??0))break;
  const xy=b?b.real(q):{x:q.x,y:-q.y};
  samples.push({t,...xy});
 }
 if(samples.length<3)return {...out,note:'타격 직후 0.15초 안에 연속된 공 중심이 3개 이상 필요합니다.'};
 const mean=fn=>samples.reduce((n,q)=>n+fn(q),0)/samples.length;
 const t=mean(q=>q.t),x=mean(q=>q.x),y=mean(q=>q.y);
 const den=mean(q=>(q.t-t)**2);
 const vx=mean(q=>(q.t-t)*(q.x-x))/den,vy=mean(q=>(q.t-t)*(q.y-y))/den;
 const v=Math.hypot(vx,vy),dt=samples.at(-1).t-samples[0].t;
 const error=Math.sqrt(mean(q=>(q.x-x-vx*(q.t-t))**2+(q.y-y-vy*(q.t-t))**2));
 const first=P(a,hit+1)[0],last=P(a,hit+samples.length)[0];
 if(Math.hypot(last.x-first.x,last.y-first.y)<6||error>.12*v*dt||!Number.isFinite(v))
   return {...out,note:'이동량이 작거나 경로가 불안정합니다. 타격 직후의 공 중심을 다시 확인하세요.'};
 if(b)out.kph=v*3.6;
 out.speed=b?out.kph.toFixed(1)+' km/h':Math.round(v)+' px/s';
 out.degrees=Math.atan2(-vy,Math.abs(vx))*180/Math.PI;
 out.angle=(Math.abs(out.degrees)<.5?'수평':(out.degrees>0?'하향 ':'상향 ')+Math.abs(out.degrees).toFixed(1)+'°');
 out.note='타격 직후 '+samples.length+'개 점 · '+Math.round(dt*1000)+' ms 동안의 '+(b?'보정 평면':'화면')+' 평균 속도와 수평 기준 각도입니다. 깊이 방향 속도는 제외됩니다.';
 return out;
}
function impactOverlay(a,pt){
 const p=P(a,a.f),q=p[0],k=a.data.hand;
 const c=a.data.contact;
 if(c&&c.f===a.f){
  const t=pt(c);
  if(trusted(q))line(ctx,t,pt(q),green,2);
  line(ctx,{x:t.x-12,y:t.y},{x:t.x+12,y:t.y},green,4);
  line(ctx,{x:t.x,y:t.y-12},{x:t.x,y:t.y+12},green,4);
  text(ctx,'접촉점',t.x+15,t.y+26,green,18);
 }
 const elbow=p[k-2],bend=angle(p[k-4],elbow,p[k]);
 if(bend!=='—'){
  const at=pt(elbow);text(ctx,bend,at.x+10,at.y+21,pink,24);
 }
 if(!trusted(q))return;
 const v=pt(q);ctx.beginPath();ctx.arc(v.x,v.y,15,0,2*Math.PI);ctx.strokeStyle=yellow;ctx.lineWidth=3;ctx.stroke();
 if(trusted(p[k-4]))line(ctx,pt(p[k-4]),v,yellow,2,true);
 text(ctx,'타격 순간 · 공 중심',clamp(v.x+18,15,C.width-210),Math.max(82,v.y-20),yellow,19);
}
function spinResult(a){
 const spin=a.data.spin;
 if(!spin||!spin.turns||!Number.isInteger(spin.end)||spin.start<(M(a)[4]??Infinity))return;
 const dt=sec(a,spin.end)-sec(a,spin.start);
 if(dt<=0||spin.end-spin.start<4*spin.turns)return;
 return 60*spin.turns/dt;
}
function renderSpin(){
 const spin=s.data.spin,rate=spinResult(s);
 $('turns').value=spin?.turns??'';
 $('spinInfo').textContent=!spin?'타격 시점 지정 후 시작과 종료를 표시하세요.':
  fmt(sec(s,spin.start))+' → '+(spin.end==null?'종료 미지정':fmt(sec(s,spin.end)))+
  (rate!=null?' · 수동 추정 '+Math.round(rate)+' RPM':spin.end!=null&&spin.turns?' · 한 바퀴당 4프레임 미만이라 계산을 보류합니다.':' · 회전 횟수와 구간을 확인하세요.');
}
function setSpin(which){
 if(busy||!isAttack(idx)||!s.n)return;
 stop();
 if(which==='start'&&s.f<(M(s)[4]??Infinity))return say('타격을 지정한 뒤 그 시점부터 측정하세요.');
 if(which==='end'&&!(s.f>s.data.spin?.start))return say('시작보다 뒤의 프레임을 선택하세요.');
 checkpoint();
 if(which==='clear')delete s.data.spin;
 else if(which==='start')s.data.spin={start:s.f,turns:s.data.spin?.turns};
 else s.data.spin.end=s.f;
 renderSpin();
}
$('spinStart').onclick=()=>setSpin('start');$('spinEnd').onclick=()=>setSpin('end');$('spinClear').onclick=()=>setSpin('clear');
$('turns').onchange=()=>{
 const n=+$('turns').value;
 if(!s.data.spin||!Number.isInteger(n)||n<1||n>100||busy){renderSpin();return say('시작점을 먼저 지정하고 1~100 사이 정수를 입력하세요.')}
 checkpoint();s.data.spin.turns=n;renderSpin();
};
function armFeedback(a,m=spikeReview.metrics(a),r=strike(a)){
 const k=a.data.hand,[,,take,draw,hit,land]=M(a),p=P(a,hit),back=P(a,draw),notes=[];
 const before=angle(back[k-4],back[k-2],back[k]),arm=angle(p[k+2],p[k-4],p[k-2]);
 if(m.elbow!=='—'){
  if(before!=='—'&&draw<hit){
   const delta=parseInt(m.elbow)-parseInt(before);
   notes.push('팔꿈치 내각이 팔 당김 '+before+'에서 타격 '+m.elbow+'로 '+(delta>0?delta+'° 커졌습니다.':delta<0?-delta+'° 작아졌습니다.':'같습니다.')+
    (delta>0?' 타격 직전부터 팔이 펴지는 시점을 비교하세요.':' 손이 공에 닿기 전에 팔이 이미 펴졌는지 두 장면을 확인하세요.'));
  }else notes.push('타격 팔꿈치 내각은 '+m.elbow+'입니다. 팔 당김 시점도 지정하면 펼침 변화를 비교합니다.');
 }else notes.push('타격 쪽 어깨·팔꿈치·손목이 모두 보여야 팔 모양을 비교할 수 있습니다.');
 if(arm!=='—')notes.push('타격 시 몸통과 위팔 사이의 화면상 각도는 '+arm+'입니다. 같은 방향에서 촬영한 다른 시도와 비교하세요.');
 if(trusted(back[k-2])&&trusted(back[k-4])){
  const diff=Math.round(back[k-4].y-back[k-2].y);
  notes.push('팔 당김 시 팔꿈치는 '+(diff===0?'어깨와 같은 높이입니다.':'어깨보다 '+Math.abs(diff)+' px '+(diff>0?'위':'아래')+'입니다.')+' 팔꿈치가 올라가는 순간과 몸통 회전을 함께 보세요.');
 }
 if(m.delay!=null){
  const gap=Math.round(Math.abs(m.delay)*1000);
  notes.push('타격은 골반 정점'+(gap?'보다 '+gap+' ms '+(m.delay>0?'뒤':'앞'):'과 같은 프레임')+'입니다. '+(m.delay>0?'정점과 타격 사이에 팔이 얼마나 더 펴졌는지 확인하세요.':'골반이 올라오는 동안 손이 공에 도달하는 순서를 확인하세요.'));
 }
 if(span(a,2,5)&&take<hit&&hit<land)
   notes.push('전체 체공의 '+Math.round(100*span(a,2,4)/span(a,2,5))+'% 지점에서 타격했습니다. 같은 토스에서 도움닫기 시작과 도약 시점을 비교하세요.');
 const timing=approachTiming(a);
 if(timing)notes.push('도약은 들어오는 토스의 관찰된 최고점'+(timing.ms===0?'과 같은 프레임입니다.':'보다 '+Math.abs(timing.ms)+' ms '+(timing.ms>0?'뒤입니다.':'앞입니다.'))+' 동일한 높이의 토스끼리 비교하세요.');
 if(r.offset)notes.push('공 중심은 타격 어깨 기준 화면 '+r.offset+'입니다. 공과 손바닥이 맞닿는 정확한 지점은 직접 확인하세요.');
 return notes;
}
function qualityChecks(a){
 const {videoWidth:w,videoHeight:h}=a.v,notes=[];
 if(Math.min(w,h)<720)notes.push('짧은 변이 720px 미만입니다. 작은 공과 손목 위치를 확대해 확인하세요.');
 if(a.data.fps<50)notes.push('빠른 타격에서 시간 오차가 큽니다. 한 프레임은 약 '+Math.round(1000/a.data.fps)+' ms입니다.');
 if(!a.pts)notes.push('고정 간격 추정 중입니다. 추적점 설정에서 FPS를 확인하세요.');
 if(a.pts?.length>2){
  const nominal=1/a.data.fps;
  if(a.pts.some((t,i)=>i&&Math.abs(t-a.pts[i-1]-nominal)>.2*nominal))notes.push('프레임 간격이 일정하지 않아 원본 시각을 적용합니다.');
 }
 if(a.file?.size>180000000)notes.push('파일이 큽니다. 기기 메모리가 부족하면 짧게 잘라 주세요.');
 return notes.length?notes:['해상도와 프레임 간격에 특이사항이 없습니다. 흐림과 카메라 흔들림은 직접 확인하세요.'];
}
function renderLab(){
 $('attackTabs').hidden=!(isAttack(idx)||idx===5);
 for(const [id,i] of [['attackA',2],['attackB',4],['duel',5]])$(id).classList.toggle('on',i===idx);
 $('syncTools').hidden=idx!==5||!ready();
 $('impact').hidden=!isAttack(idx)||!s.n;
 $('quick').hidden=$('ballPanel').hidden=cmp()||!s.n;
 $('report').disabled=!ready()||busy;
 if(cmp()||!s.n)return;
 $('qualityMeta').textContent=s.v.videoWidth+' × '+s.v.videoHeight+' · '+s.data.fps.toFixed(1)+' FPS';
 $('quality').textContent=qualityChecks(s).join(' ');
 $('plane').checked=!!s.data.confirmed;
 $('plane').parentElement && ($('plane').parentElement.hidden=!isAttack(idx));
 $('calStatus').textContent=!basis(s)?'거리 보정 전 · 추적점 설정에서 안테나 교차점, 안테나 끝, 네트 안쪽 1 m를 찍으세요.':
 !isAttack(idx)?'네트 평면을 기준으로 토스 거리를 계산합니다.':calibrated(s)?'평면 보정 적용 · 공 속도는 km/h, 높이는 cm로 환산합니다.':
 s.data.confirmed?'기준점 간격 또는 방향을 확인하세요.':'촬영 조건 확인 전에는 화면 단위로만 표시합니다.';
 $('ballNote').textContent='공 누락 구간과 검토할 위치 '+ballIssues(s).length+'개 · 5프레임 이하의 짧은 공백만 보간합니다.';
 if(!isAttack(idx))return;
 armPlot(s);renderSpin();
 $('setContact').disabled=M(s)[4]==null;
 $('clearContact').hidden=!s.data.contact;
 $('contactNote').textContent=s.data.contact?'직접 표시 · '+contactReadout(s).join(' / '):'타격 프레임에서 손과 공이 맞닿은 위치를 직접 지정하세요. 가려지면 비워 두세요.';
 const r=strike(s);$('atHit').disabled=M(s)[4]==null;
 const cards=[['타격 후 공 속도',r.speed],['비행각',r.angle],['네트 위 공 중심',r.net!=null?r.net+' cm':null],['손목과 공 중심 간격',r.wristGap!=null?r.wristGap+' px':null]];
 $('strikeCards').innerHTML=cards.map(([k,v])=>'<div class="stat"><small>'+k+'</small><b class="value">'+(v??'—')+'</b></div>').join('');
 $('strikeNote').textContent=r.note;
 $('armTips').innerHTML=armFeedback(s).map(x=>'<p>'+x+'</p>').join('');
}
$('plane').onchange=()=>{if(busy||cmp())return;checkpoint();s.data.confirmed=$('plane').checked;refresh()};
$('atHit').onclick=()=>{go(4);$('stage').scrollIntoView?.({block:'center'})};
$('shoot').onclick=()=>{stop();$('cameraGuide').showModal()};

let contactTarget=null;
function contactMode(){
 return contactTarget===s&&!cmp()&&isAttack(idx)&&s.f===M(s)[4]&&!busy&&!playing;
}
$('setContact').onclick=()=>{
 if(busy||!isAttack(idx)||M(s)[4]==null)return;
 stop();aiming=false;$('edit').open=false;showOverlays=true;
 const toggled=contactMode();go(4);contactTarget=toggled?null:s;draw();
 if(!toggled)$('stage').scrollIntoView?.({block:'center'});
};
$('clearContact').onclick=()=>{
 if(busy||!s.data.contact)return;
 stop();checkpoint();delete s.data.contact;contactTarget=null;refresh();
};
function setContact(q){
 if(!contactMode())return;
 checkpoint();s.data.contact={x:q.x,y:q.y,f:s.f};contactTarget=null;refresh();
 say('접촉점을 기록했습니다. 직접 지정한 화면상 위치입니다.');
}
function contactReadout(a){
 const {contact:c,hand}=a.data;
 if(!c||c.f!==M(a)[4])return [];
 const p=P(a,c.f),b=calibrated(a),lines=[];
 const rel=(origin,label)=>{
  if(!trusted(origin))return;
  const dx=Math.round(c.x-origin.x),dy=Math.round(origin.y-c.y);
  const axis=(value,pos,neg)=>value?(value>0?pos:neg)+' '+Math.abs(value)+' px':'0 px';
  lines.push(label+' 기준 화면 '+axis(dx,'오른쪽','왼쪽')+' · '+axis(dy,'위','아래'));
 };
 rel(p[0],'공 중심');rel(p[hand-4],'타격 어깨');
 if(b)lines.push('네트 상단 대비 '+Math.round(b.real(c).y*100)+' cm');
 if(!lines.length)lines.push('공 중심 또는 타격 어깨를 표시하면 상대 위치를 확인할 수 있습니다.');
 return lines;
}

// Only report an incoming apex if the ball is observed on both sides of it.
function approachTiming(a){
 const t=Lab.timing(a);
 if(t.relative!=null)return {f:t.top,ms:t.relative};
}
function observedTop(a){
 const take=M(a)[2],hit=M(a)[4];
 if(hit==null)return;
 const seq=[];
 for(let f=hit-1;f>=(a.data.release??0)&&hit-f<=1200&&sec(a,hit)-sec(a,f)<=(a.data.release==null?1.5:5);f--){
  const p=P(a,f)[0];
  if(!trusted(p))break;
  seq.unshift({f,y:p.y});
 }
 if(seq.length<5)return;
 const top=seq.reduce((p,q)=>p.y<=q.y?p:q),i=seq.indexOf(top);
 if(i<2||i>seq.length-3||seq[0].y-top.y<4||seq.at(-1).y-top.y<4)return;
 return {f:top.f};
}
function armPlot(a){
 const start=M(a)[3]??M(a)[2],end=M(a)[4],canvas=$('armPlot');
 canvas.hidden=true;$('armPlotHint').hidden=true;canvas.onclick=null;
 if(start==null||!(end>start)||end-start>600)return;
 const k=a.data.hand,points=[];
 for(let f=start;f<=end;f++){
  const p=P(a,f),elbow=parseInt(angle(p[k-4],p[k-2],p[k]));
  if(Number.isFinite(elbow))points.push({x:70+486*(sec(a,f)-sec(a,start))/(sec(a,end)-sec(a,start)),y:150-elbow*2/3,f});
 }
 if(points.length<2||sec(a,end)<=sec(a,start))return;
 const pen=canvas.getContext('2d');
 canvas.hidden=false;$('armPlotHint').hidden=false;
 pen.clearRect(0,0,600,210);
 for(const n of [0,90,180]){
  const y=150-n*2/3;line(pen,{x:70,y},{x:560,y},'#383a46',2);text(pen,n+'°',3,y+6,white,22);
 }
 points.forEach((p,i)=>{
  const prev=points[i-1];
  if(prev&&prev.f===p.f-1)line(pen,prev,p,pink,4);
  dot(pen,p,4,blue);
 });
 text(pen,M(a)[3]!=null?'팔 당김':'도약',68,193,white,23);text(pen,'타격',510,193,white,23);
 canvas.onclick=e=>{
  if(busy||a!==s||cmp())return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*600/r.width;
  const q=points.reduce((p,q)=>Math.abs(p.x-x)<Math.abs(q.x-x)?p:q);
  stop();seek(q.f);$('stage').scrollIntoView?.({block:'center'});
 };
}
