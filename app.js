
'use strict';
const $=s=>document.getElementById(s), C=$('screen'),ctx=C.getContext('2d'),G=$('chart'),gc=G.getContext('2d'),green='#62e6ab',yellow='#ffd06a',pink='#ff8cac',blue='#80d8ff',white='#f6f6ff';
const labels=['백토스 A','백토스 B','스파이크 A','두 토스 비교','스파이크 B','스파이크 비교'];
const toss=[['발 이동','Footwork','공이 내려오기 전에 발을 먼저 옮겨 보세요. 마지막 두 걸음을 작게 조절하면서 공이 이마 위로 들어오는지 확인하세요.'],['준비 자세','Load','양손을 이마 위에 미리 준비하세요. 공을 기다리는 동안 무릎과 고관절이 함께 굽혀지는지 살펴보세요.'],['접촉 · 릴리스','Contact & Release','두 손이 공에서 동시에 떨어지는지 한 프레임씩 살펴보세요. 몸이 일찍 뒤로 젖혀지면 앞토스와 같은 준비 자세에서 방향만 바꿔 연습하세요.'],['자세 회복','Recovery','공을 보낸 뒤 첫발이 어디에 닿는지 살펴보세요. 균형을 되찾으며 공격 커버 위치로 움직여 보세요.'],['공 도착','공격수 접촉','공격수가 처음 공을 친 순간의 공 중심과 목표 십자선을 비교하세요. 같은 위치에서 두 번 시도해 좌우 편차를 확인하세요.']];
const spike=[['도움닫기','Stride','공의 정점을 보며 출발 시점을 정하세요. 마지막 두 걸음에서 속도가 붙는지 확인하세요.'],['발 디딤','Plant','끝에서 두 번째 스텝을 길게, 마지막 발을 빠르게 디뎌 보세요. 양팔이 뒤로 갈 때 고관절이 함께 낮아지는지 살펴보세요.'],['도약','Takeoff','양팔을 위로 올리는 순간과 무릎이 펴지는 순간을 비교하세요. 앞으로 많이 흐른다면 마지막 발의 위치를 조금씩 조절해 보세요.'],['팔 당기기','Arm Draw','반대 손으로 공을 가리키며 타격 팔꿈치를 뒤로 당겨 보세요. 몸통이 회전하기 전에 손이 먼저 나가는지 살펴보세요.'],['타격','Hit','타격 어깨보다 살짝 앞에서 팔을 길게 뻗어 맞히는지 확인하세요. 손목 궤적과 고관절 정점의 시차도 함께 살펴보세요.'],['착지','Landing','첫 접지 후 무릎과 고관절이 함께 굽혀지는지 확인하세요. 착지 후 다음 동작을 시작할 수 있는지 살펴보세요.']];
const joints=['공 중심','머리','왼쪽 어깨','오른쪽 어깨','왼쪽 팔꿈치','오른쪽 팔꿈치','왼쪽 손목','오른쪽 손목','왼쪽 고관절','오른쪽 고관절','왼쪽 무릎','오른쪽 무릎','왼쪽 발목','오른쪽 발목'];
const refs=['네트 상단과 안테나 교차점','안테나 끝 (+0.8 m)','네트 안쪽 1 m 지점','선수 발밑 바닥'];
const edges=[[1,2],[1,3],[2,3],[2,4],[4,6],[3,5],[5,7],[2,8],[3,9],[8,9],[8,10],[9,11],[10,12],[11,13]];
let idx=2,zoom=false,busy=false,playing=false,progress=0,tm,clock,base,rec,editHistory=[],ticket=0;
function blank(i){let v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';return {v,i,f:0,n:0,pts:null,data:{marks:[],points:{},ref:[],fps:30,hand:7},name:''}}
let clips=[0,1,2,3,4].map(blank),s=clips[2];
const isAttack=i=>i===2||i===4;
const modes=()=>isAttack(idx)?spike:toss, cmp=()=>idx===3||idx===5, P=(a,f)=>a.data.points[f]||{}, M=a=>idx===5&&a.data.auto?.proxy?comparisonMarks(a):a.data.marks,sec=(a,f)=>a.pts?.[f]??f/a.data.fps,clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),fmt=t=>Math.floor(t/60).toString().padStart(2,'0')+':'+(t%60).toFixed(3).padStart(6,'0'),span=(a,x,y)=>M(a)[x]!=null&&M(a)[y]>M(a)[x]?sec(a,M(a)[y])-sec(a,M(a)[x]):null;
function say(t){$('msg').textContent=t;$('msg').hidden=false;clearTimeout(tm);tm=setTimeout(()=>$('msg').hidden=true,3900)}
function frame(a,t){if(!a.pts)return clamp(Math.floor(t*a.data.fps+1e-5),0,a.n-1);let lo=0,hi=a.n;while(lo+1<hi){let m=(lo+hi)>>1;if(a.pts[m]<=t+1e-6)lo=m;else hi=m}return lo}
function checkpoint(){editHistory.push(JSON.stringify(s.data));if(editHistory.length>18)editHistory.shift()}
function basis(a){let [o,v,u]=a.data.ref;if(!o||!u||!v)return;let x=u.x-o.x,y=u.y-o.y,h=(v.x-o.x)/.8,k=(v.y-o.y)/.8,d=x*k-y*h;if(Math.abs(d)<25)return;let real=p=>({x:((p.x-o.x)*k-(p.y-o.y)*h)/d,y:((p.y-o.y)*x-(p.x-o.x)*y)/d}),px=p=>({x:o.x+p.x*x+p.y*h,y:o.y+p.x*y+p.y*k});return {real,px}}
const target={x:.5,y:.7},hip=p=>p[8]&&p[9]?{x:(p[8].x+p[9].x)/2,y:(p[8].y+p[9].y)/2,h:p[8].h||p[9].h}:null;
function flight(a){let b=basis(a),l=M(a)[2],r=M(a)[4],T=span(a,2,4),start=P(a,l)[0],end=P(a,r)[0],o={b,l,r,T};if(!b&&a.data.goal&&trusted(end)&&T){
 const dx=end.x-a.data.goal.x,dy=end.y-a.data.goal.y;
 o.delta=Math.round(Math.hypot(dx,dy))+' px';
 o.dir='화면 목표 · '+(dx<0?'왼쪽 ':'오른쪽 ')+Math.round(Math.abs(dx))+' · '+(dy<0?'위 ':'아래 ')+Math.round(Math.abs(dy))+' px';
}
if(!T||!b||r-l>18000)return o;
if(!trusted(start)){
 o.total=r-l+1;o.n=0;
 for(let f=l;f<=r;f++){const q=P(a,f)[0];if(trusted(q))o.n++}
 return o;
}
let p=b.real(start);o.ideal=f=>{let t=sec(a,f)-sec(a,l);return {x:p.x+(.5-p.x)*t/T,y:p.y+(.7-p.y)*t/T+4.905*t*(T-t)}};
o.gap=f=>{let q=b.real(P(a,f)[0]),w=o.ideal(f);return Math.hypot(q.x-w.x,q.y-w.y)};
let total=r-l+1,n=0,ok=0,auto=0;for(let f=l;f<=r;f++){let c=P(a,f)[0];if(!trusted(c))continue;n++;if(c.a)auto++;if(o.gap(f)<=.21+1e-9)ok++}
Object.assign(o,{n,total,ok,auto});if(n===total)o.score=(100*ok/n).toFixed(1)+'%';
if(trusted(end)){let q=b.real(end),dx=q.x-.5,dy=q.y-.7;o.delta=Math.round(100*Math.hypot(dx,dy))+' cm';o.dir=[Math.abs(dx)>=.005?(dx>0?'안쪽 ':'바깥 ')+Math.round(Math.abs(dx)*100)+' cm':'',Math.abs(dy)>=.005?(dy>0?'위 ':'아래 ')+Math.round(Math.abs(dy)*100)+' cm':''].filter(Boolean).join(' · ')||'목표 중심'}return o}
function line(c,p,q,col,w=3,dash=false){if(!p||!q)return;c.beginPath();c.setLineDash(dash?[6,6]:[]);c.strokeStyle=col;c.lineWidth=w;c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();c.setLineDash([])}
function dot(c,p,r,col){if(!p)return;c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=col;c.fill()}
function text(c,str,x,y,color=white,size=21){c.fillStyle=color;c.font='600 '+size+'px system-ui';c.fillText(str,x,y)}
function cameraCenter(a){
 const center=f=>{if(a.data.zones?.[f])return a.data.zones[f];const p=P(a,f),proxy=a.data.auto?.proxy;
 if(a.data.track?.[f])return a.data.track[f];
 if(proxy&&p[1]&&f>=proxy.take-6&&f<=proxy.land+6)return {x:p[1].x,y:p[1].y+a.v.videoHeight*.056};
 return hip(p)||p[1]||p[8]||p[9]};
 const point=a.data.zones?.[a.f]||center(a.f);
 if(!zoom||!a.data.auto)return point;
 let x=0,y=0,n=0;
 for(let f=Math.max(0,a.f-3);f<=Math.min(a.n-1,a.f+3);f++){
  const q=center(f);if(q){x+=q.x;y+=q.y;n++}
 }
 if(n)return {x:x/n,y:y/n};
 for(let i=4;i<=Math.min(45,a.n);i++){
  const q=center(a.f-i)||center(a.f+i);
  if(q)return q;
 }
 return null;
}
// Keep the court visible in the overview. In slow motion frame the athlete,
// using the median apparent size rather than a fixed zoom for every clip.
function reviewScale(a,W,film){
 const v=a.v,base=Math.min(W/v.videoWidth,C.height/v.videoHeight);
 if(!a.data.auto||!isAttack(a.i)||cmp())return zoom?2.25:1;
 if(!zoom)return film?Math.min(1.95,Math.max(1,W/v.videoWidth/base)):1;
 const heights=[];
 for(let f=Math.max(0,a.f-8);f<=Math.min(a.n-1,a.f+8);f++){
  const p=P(a,f),h=hip(p);
  if(p[1]&&h&&h.y>p[1].y)heights.push(h.y-p[1].y);
 }
 if(!heights.length)return 2.25;
 const unit=heights.sort((l,r)=>l-r)[heights.length>>1];
 return clamp(C.height/(4.32*unit*base),1,5);
}
// Points stay in source coordinates. Reproject the whole flight into the
// current camera crop, never carry pixels over from a previous pan.
function ballTrail(a,pt,hit,full){
 const fps=a.data.fps,w=a.v.videoWidth,h=a.v.videoHeight;
 const start=a.data.release??Math.max(0,(hit??a.f)-Math.ceil(fps*1.6));
 const end=Math.min(a.n-1,full?hit+Math.ceil(3*fps):a.f,(hit??a.f)+Math.ceil(3*fps));
 if(hit!=null&&a.f>hit+3.5*fps&&!full)return;
 const parts=[];
 let old;
 for(let j=start;j<=end;j++){
  let b=P(a,j)[0];
  if(!b)continue;
  // Smooth only the display of consecutive points before impact. Keep the
  // apex, release and impact fixed, and leave raw points intact for metrics.
  if(j>start&&j<end&&j!==a.data.apex&&(hit==null||j<hit-1)){
   const l=P(a,j-1)[0],u=P(a,j+1)[0];
   if([l,b,u].every(trusted)&&Math.hypot(u.x-l.x,u.y-l.y)<.11*h&&Math.hypot(l.x+u.x-2*b.x,l.y+u.y-2*b.y)<.035*h)
    b={...b,x:(l.x+2*b.x+u.x)/4,y:(l.y+2*b.y+u.y)/4};
  }
  if(old){
   const gap=j-old.j,dt=sec(a,j)-sec(a,old.j),d=Math.hypot(b.x-old.b.x,b.y-old.b.y);
   if(gap<=2&&dt>0&&dt<=.105&&d<Math.hypot(w,h)*Math.min(.21,dt*4)){
    parts.push({u:pt(old.b),v:pt(b),out:hit!=null&&j>hit,dash:gap>1||!trusted(old.b)||!trusted(b)});
   }
  }
  old={b,j};
 }
 ctx.save();ctx.lineCap='round';ctx.shadowBlur=0;
 const ink='#21131ed9',gold='#ffdb50',rose='#ff658f';
 for(const border of [true,false])for(const q of parts)
  line(ctx,q.u,q.v,border?ink:q.out?rose:gold,border?11:6,q.dash);
 const tail=parts.at(-1);
 if(tail?.out&&!tail.dash){
  const {u,v}=tail,t=Math.atan2(v.y-u.y,v.x-u.x);
  for(const s of [-.5,.5]){
   const tip={x:v.x-22*Math.cos(t+s),y:v.y-22*Math.sin(t+s)};
   line(ctx,v,tip,ink,10);line(ctx,v,tip,rose,6);
  }
 }
 if(hit!=null&&(full||a.f>=hit)&&P(a,hit)[0]){
  const q=pt(P(a,hit)[0]);dot(ctx,q,11,ink);dot(ctx,q,7,P(a,hit)[0].h?'#ffad65':gold);
 }
 ctx.restore();
}
function flightView(a,hit,W){
 const pts=[];
 for(let f=Math.max(0,a.data.release??hit-Math.ceil(1.6*a.data.fps));f<=Math.min(a.n-1,hit+Math.ceil(3*a.data.fps));f++){
  const p=P(a,f);
  if(p[0])pts.push(p[0]);
 }
 if(pts.length<4)return;
 const p=P(a,hit),h=p[1],hipPoint=hip(p);
 if(h&&hipPoint)pts.push(h,hipPoint,{x:h.x,y:Math.min(a.v.videoHeight,hipPoint.y+1.2*Math.abs(hipPoint.y-h.y))});
 const bounds=k=>[Math.min(...pts.map(q=>q[k])),Math.max(...pts.map(q=>q[k]))];
 const [x,r]=bounds('x'),[y,b]=bounds('y');
 const base=Math.min(W/a.v.videoWidth,C.height/a.v.videoHeight);
 return {x:(x+r)/2,y:(y+b)/2,z:clamp(.84*Math.min(W/Math.max(1,r-x),C.height/Math.max(1,b-y))/base,1,4)};
}
function cleanOverlay(a,pt,X,W,overview,stage,full){
 const f=a.f,p=P(a,f),k=a.data.hand,alt=a.data.auto.proxy;
 const hit=alt?.hit??M(a)[4],take=alt?.take??M(a)[2],land=alt?.land??M(a)[5];
 const lead=Math.round(.45*a.data.fps);
 const trace=(fn,color,lo,width)=>{
  for(let j=lo+1;j<=f;j++){
   const l=fn(P(a,j-1)),u=fn(P(a,j));
   if(!l||!u||Math.hypot(l.x-u.x,l.y-u.y)>(color===pink?.044:.095)*a.v.videoHeight)continue;
   line(ctx,pt(l),pt(u),color,width,l.h||u.h);
  }
 };
 const tag=(q,label,color)=>{
  const v=pt(q),w=label.length*23+24;
  const x=v.x>X+W*.55?v.x-w-32:v.x+32,y=clamp(v.y-54,10,C.height-54);
  if(x<X||x+w>X+W)return;
  ctx.fillStyle='#0d1019ec';ctx.fillRect(x,y,w,39);text(ctx,label,x+12,y+27,color,22);
 };
 ctx.shadowColor='#0c0c16';ctx.shadowBlur=3;
 const lock=a.data.zones?.[f];
 if(lock){
  const u=pt(lock),r=lock.size||a.v.videoHeight*.055;
  const b=pt({x:lock.x+r,y:lock.y+1.18*r});
  ctx.save();ctx.strokeStyle='#6cebd4';ctx.lineWidth=3;ctx.setLineDash([8,6]);
  ctx.strokeRect(2*u.x-b.x,2*u.y-b.y,2*(b.x-u.x),2*(b.y-u.y));ctx.restore();
  tag(lock,'위치 추정',green);
 }
 if(overview){
  if(p[1]&&a.data.auto?.descent==null){
   const u=pt(p[1]),x=clamp(u.x-59,X+8,X+W-128),y=clamp(u.y-86,8,C.height-48);
   ctx.fillStyle='#982443';ctx.fillRect(x,y,118,40);text(ctx,'공격자',x+22,y+28,white,23);
   line(ctx,{x:x+59,y:y+40},{x:u.x,y:u.y-14},pink,2);
  }
 }else{
  const arm=stage===3||stage===4,leg=[0,1,2,5].includes(stage);
  // Do not highlight a low wrist as the striking hand on an unverified turn.
  const bend=a.data.auto.bend;
  const ambiguous=bend!=null&&hit==null&&Math.abs(f-bend)<=a.data.fps*.12;
  // Keep the body readable when the wrist disappears. Show secondary
  // limbs faintly, only when observed. Do not borrow a bystander's arm.
  const primary=i=>i<=3||(arm?i===k||i===k-2:leg?i>=8:true);
  const visible=i=>!(ambiguous&&i>=4&&i<=7)&&(primary(i)||trusted(p[i]));
  if(stage===5&&take!=null&&land!=null&&f>=land&&sec(a,f)-sec(a,land)<.35&&!a.data.auto.indirect){
   const start=hip(P(a,take)),end=hip(P(a,land)),r=a.data.auto.scale;
   if(trusted(start)&&trusted(end)&&Math.abs(end.x-start.x)>r*.32){
    const u=pt(start),v=pt(end);
    line(ctx,{x:u.x,y:u.y-30},{x:u.x,y:v.y+30},white,2,true);
    line(ctx,{x:u.x,y:v.y},v,green,4);
    dot(ctx,{x:u.x,y:v.y},6,green);dot(ctx,v,7,green);
   }
  }
  trace(hip,'#65e1d2',Math.max(0,f-lead),arm?2:3);
  if(!leg&&!ambiguous)trace(t=>t[k],pink,Math.max(0,f-Math.ceil(.15*a.data.fps)),2);
  for(const [i,j] of edges){
   if(!visible(i)||!visible(j))continue;
   const u=p[i],v=p[j];if(!u||!v)continue;
   const color=!primary(j)?'#c8e4f5aa':(j===k||j===k-2)?pink:'#f4f5ff';
   line(ctx,pt(u),pt(v),color,primary(j)?3:2,u.h||v.h);
  }
  for(let i=1;i<=13;i++)if(visible(i)&&p[i]){
   const u=pt(p[i]);if(!primary(i)){dot(ctx,u,3,'#d0e9ffbb');continue}dot(ctx,u,i===1?9:6,'#141726');dot(ctx,u,i===1?6:4,i===k||i===k-2?pink:i===8||i===9?green:white);
  }
  // Show the measured displacement in the current crop, even when it pans.
  if(stage===2&&alt&&a.data.track){
   const start=a.data.track[alt.take],end=a.data.track[alt.peak];
   if(start&&end&&!start.h&&!end.h&&start.y-end.y>5){
    const u=pt(start),v=pt(end),theta=Math.atan2(v.y-u.y,v.x-u.x);
    const col='#64f4de';
    line(ctx,u,{x:u.x,y:v.y},white,3,true);
    line(ctx,u,v,col,6);dot(ctx,u,8,col);
    for(const d of [-.55,.55])line(ctx,v,{x:v.x-21*Math.cos(theta+d),y:v.y-21*Math.sin(theta+d)},col,6);
   }
  }
  const rear=a.data.track?.[f]?.rear;
  if(!leg&&rear&&f<hit&&f>=take&&!p[k]?.fit){
   if(!p[k]&&p[k-4])line(ctx,pt(p[k-4]),pt(rear),pink,3,true);
   dot(ctx,pt(rear),7,pink);
  }
 }
 ballTrail(a,pt,hit??a.data.auto.bend,full);
 if(p[0]){
  const q=pt(p[0]),estimate=p[0].h;
  ctx.save();ctx.strokeStyle=estimate?'#ffad65':hit!=null&&f>hit?'#ff658f':yellow;
  if(estimate)ctx.setLineDash([6,5]);
  ctx.lineWidth=3;ctx.beginPath();ctx.arc(q.x,q.y,overview?12:20,0,Math.PI*2);ctx.stroke();ctx.restore();
  if(hit!=null&&f===hit&&!overview&&!a.data.auto.jump)tag(p[0],'타격 추정',yellow);
 }
 ctx.shadowBlur=0;
}
function view(a,X,W,film=false,stage=null,wide=false,source=a.v){
const hit=a.data.auto?.proxy?.hit??M(a)[4];
const full=!!(hit!=null&&a.data.auto&&isAttack(a.i)&&!cmp()&&(wide||!film&&window.quickAnalyze?.simple()&&!playing&&a.f===hit));
const following=hit!=null&&a.f>hit&&P(a,a.f)[0]&&a.data.auto&&isAttack(a.i)&&!cmp()&&(film||window.quickAnalyze?.simple());
const fit=a.replayCrop||((full&&(wide||!zoom)||following&&zoom)?flightView(a,hit,W):null);
let p=P(a,a.f),v=a.v,h=fit||cameraCenter(a),z=fit?fit.z:h?reviewScale(a,W,film):1,scale=Math.min(W/v.videoWidth,C.height/v.videoHeight)*z,w=v.videoWidth*scale,k=v.videoHeight*scale,dx=w<=W?(W-w)/2:clamp(W/2-(h?.x??v.videoWidth/2)*scale,W-w,0),dy=k<=C.height?(C.height-k)/2:clamp(C.height/2-(h?.y??v.videoHeight/2)*scale,C.height-k,0);
if(!fit&&h&&zoom&&a.data.auto&&isAttack(a.i)&&!cmp()&&k>C.height)dy=clamp(dy+C.height*.058,C.height-k,0);
let pt=q=>q&&({x:q.x*scale+dx+X,y:q.y*scale+dy});a.unmap=(x,y)=>({x:(x-X-dx)/scale,y:(y-dy)/scale});
ctx.save();ctx.beginPath();ctx.rect(X,0,W,C.height);ctx.clip();ctx.drawImage(source,X+dx,dy,w,k);if(a.anchor&&a.anchor.f===a.f&&!P(a,a.f)[1]&&!playing&&showOverlays){const hit=pt(a.anchor);dot(ctx,hit,13,'#42edc8');dot(ctx,hit,6,'#13151c')}
if(!showOverlays||window.ballCorrection?.active()&&!film){ctx.restore();return}
if(isAttack(a.i)&&a.data.auto&&(film||window.quickAnalyze?.simple())&&!cmp()&&rec?.state!=='recording'){
 if(!film&&zoom){
  const frames=window.quickAnalyze?.frames(a);
  if(frames)stage=frames.findLastIndex(f=>f!=null&&f<=a.f);
 }
 const bend=a.data.auto.bend;
 const showTurn=bend!=null&&hit==null&&a.f===bend&&(film?wide:!playing);
 cleanOverlay(a,pt,X,W,film&&!zoom,stage,full||showTurn);
 ctx.restore();return;
}
let o=isAttack(a.i)?{}:flight(a),b=o.b;
if(b){let t=pt(b.px(target));if(!isAttack(a.i)){line(ctx,{x:t.x-12,y:t.y},{x:t.x+12,y:t.y},pink,3),line(ctx,{x:t.x,y:t.y-12},{x:t.x,y:t.y+12},pink,3);text(ctx,'목표',t.x+14,t.y+5,pink,17)}
if(!isAttack(a.i)&&o.ideal)for(let f=o.l+1;f<=o.r;f++){let p0=pt(b.px(o.ideal(f-1))),p1=pt(b.px(o.ideal(f)));line(ctx,p0,{x:p0.x+.63*(p1.x-p0.x),y:p0.y+.63*(p1.y-p0.y)},pink,3)}}
if(!cmp()&&$('edit').open&&rec?.state!=='recording')a.data.ref.forEach((q,i)=>{if(q){dot(ctx,pt(q),6,pink);text(ctx,''+(i+1),pt(q).x+8,pt(q).y,pink,18)}});
let sp=isAttack(a.i);
if(!sp&&!b&&a.data.goal){
 const g=pt(a.data.goal);line(ctx,{x:g.x-14,y:g.y},{x:g.x+14,y:g.y},pink,3);line(ctx,{x:g.x,y:g.y-14},{x:g.x,y:g.y+14},pink,3);
 text(ctx,'화면 목표',g.x+15,g.y,pink,18);
}
const rough=a.data.auto?.proxy;
for(let f=Math.max(0,Math.min(a.f-60,M(a)[2]??a.f),a.f-600);f<=a.f;f++){
let u=P(a,f),prev=P(a,f-1),ball=u[0],color=!sp&&o.ideal&&f>=o.l&&f<=o.r&&ball&&trusted(ball)?(o.gap(f)<=.210000001?green:yellow):white;
if(ball&&!trusted(ball))color='#ff974e';if(ball){line(ctx,pt(prev[0]),pt(ball),color,3,!trusted(ball)||!trusted(prev[0]));dot(ctx,pt(ball),f===a.f?8:3,color)}
if(rough&&a.f>=rough.take&&a.f<=rough.land){
 if(f>rough.take)line(ctx,pt(prev[1]),pt(u[1]),blue,3,true);
}else if(sp){for(let fn of [hip,t=>t[a.data.hand]]){let q=fn(u),r=fn(prev);if(q&&r)line(ctx,pt(r),pt(q),fn===hip?blue:pink,4,q.h||r.h)}}}
if(sp&&a.f===M(a)[4])impactOverlay(a,pt);
if(rough&&a.f>=rough.take&&a.f<=rough.land&&p[1]){
 const q=pt(p[1]);ctx.strokeStyle=blue;ctx.lineWidth=3;ctx.beginPath();ctx.arc(q.x,q.y,21,0,Math.PI*2);ctx.stroke();
 text(ctx,'머리 경로',clamp(q.x+35,X+10,X+W-130),q.y+10,blue,22);
}
const kit=a.data.track?.[a.f];
if(kit){
 for(let f=Math.max(1,a.f-Math.round(a.data.fps*.42));f<=a.f;f++){
  const u=a.data.track[f-1],v=a.data.track[f];if(u&&v)line(ctx,pt(u),pt(v),green,3,u.h||v.h);
 }
 const q=pt(kit);ctx.strokeStyle=green;ctx.lineWidth=3;ctx.beginPath();ctx.arc(q.x,q.y,12,0,Math.PI*2);ctx.stroke();
 if(kit.rear){const v=pt(kit.rear);dot(ctx,v,7,pink);text(ctx,'팔 후보',clamp(v.x+16,X+8,X+W-100),v.y-10,pink,19)}
}
if(rough&&a.f===rough.hit&&p[0]){
 const q=pt(p[0]);ctx.strokeStyle=yellow;ctx.lineWidth=3;ctx.beginPath();ctx.arc(q.x,q.y,23,0,Math.PI*2);ctx.stroke();
 text(ctx,'타격 후보',clamp(q.x-45,X+10,X+W-140),Math.max(95,q.y-36),yellow,24);
}
ctx.shadowBlur=4;ctx.shadowColor='black';
edges.forEach(([i,j])=>{let h=p[i]?.h||p[j]?.h;line(ctx,pt(p[i]),pt(p[j]),h?yellow:blue,3,h)});
for(let i=1;i<=13;i++)if(p[i])dot(ctx,pt(p[i]),i===1?8:5,p[i].h?yellow:white);
if(sp&&p[a.data.hand]?.fit){
 const arm=p[a.data.hand-2];
 if(arm){const e=pt(arm);dot(ctx,e,7,pink);text(ctx,'팔 윤곽 추정',clamp(e.x+24,X+12,X+W-130),e.y-22,pink,18)}
}
if(sp)Focus.overlay(a,pt,scale);
ctx.fillStyle='#0c0e15ce';ctx.fillRect(X+17,17,Math.min(W-34,450),43);let phase=phaseAt(a);text(ctx,labels[a.i]+'   /   '+fmt(sec(a,a.f))+'   '+(phase>=0?(sp?spike:toss)[phase][0]:''),X+30,46);
if(rec?.state==='recording'&&phase>=0){
let cue=(sp?spike:toss)[phase][2].split('.')[0]+'.',ds=t=>t?t.toFixed(3)+'초':'—';
let metrics=sp?'체공 '+ds(span(a,2,5))+'   /   도약~타격 '+ds(span(a,2,4))+'   /   타격~착지 '+ds(span(a,4,5)):'정확도 '+(o.score||'—')+'   /   비행 '+ds(o.T)+'   /   이탈 '+(o.delta||'—')+' '+(o.dir||'');
ctx.fillStyle='#150c16dd';ctx.fillRect(X+17,C.height-155,W-34,94);ctx.fillStyle='#a12951';ctx.fillRect(X+17,C.height-155,6,94);text(ctx,metrics,X+34,C.height-119,pink,22);ctx.fillStyle=white;ctx.font='500 21px system-ui';ctx.fillText('연습 포인트  ·  '+cue,X+34,C.height-83,W-66)}
let note='단일 카메라 추정치'+(Object.values(p).some(x=>x.h)?'  ·  점선 관절은 가림 추정':'')+(Object.values(p).some(x=>x.a)?'  ·  자동 추적 추정':'');ctx.fillStyle='#090b11d0';ctx.fillRect(X+17,C.height-55,Math.min(W-34,575),39);text(ctx,note,X+30,C.height-28,white,18);ctx.restore()}
function phaseAt(a){let best=-1;M(a).forEach((f,i)=>{if(f!=null&&f<=a.f&&(best<0||f>=M(a)[best]))best=i});return best}
let chartSeek=null;
function chartRange(left,right,from,to,map){
 if(!(to>from))return;
 chartSeek=x=>map(from+(to-from)*clamp((x-left)/(right-left),0,1));
 $('graphJump').hidden=false;
}
G.onclick=e=>{
 if(!chartSeek||busy||!ready())return;
 const r=G.getBoundingClientRect();
 stop();seek(chartSeek((e.clientX-r.left)*G.width/r.width));
};
function updateLoop(){
 const a=s.loop||{},complete=a.start!=null&&a.end>a.start;
 $('loop').hidden=cmp()||!s.n;
 $('repeat').disabled=!complete;$('clearLoop').disabled=a.start==null;
 $('repeat').classList.toggle('on',!!a.enabled);
 $('repeat').textContent=a.enabled?'반복 ON':'반복 OFF';
 $('repeat').setAttribute('aria-pressed',String(!!a.enabled));
 $('loopNote').textContent=a.start==null?'':fmt(sec(s,a.start))+' → '+(complete?fmt(sec(s,a.end)):'끝점을 지정하세요');
}
function loopPoint(start){
 if(!s.n||busy||cmp())return;
 stop();
 if(start)s.loop={start:s.f,enabled:false};
 else if(s.loop?.start==null||s.f<=s.loop.start)return say('시작점보다 뒤의 프레임을 끝점으로 지정하세요.');
 else Object.assign(s.loop,{end:s.f,enabled:true});
 updateLoop();
}
$('loopStart').onclick=()=>loopPoint(true);
$('loopEnd').onclick=()=>loopPoint(false);
$('repeat').onclick=()=>{
 if(!busy&&!cmp()&&s.loop?.end!=null){s.loop.enabled=!s.loop.enabled;updateLoop()}
};
$('clearLoop').onclick=()=>{if(!busy&&!cmp()){s.loop=null;updateLoop()}};
$('nextGap').onclick=()=>{
 if(busy||cmp()||isAttack(idx))return;
 const o=flight(s);
 if(!o.total)return;
 for(let i=1;i<=o.total;i++){
  const f=o.l+((s.f>=o.l&&s.f<=o.r?s.f-o.l+i:i-1)%o.total);
  const p=P(s,f)[0];
  if(!trusted(p)){
   stop();seek(f);$('edit').open=true;$('point').value='0';$('occluded').checked=false;aiming=false;refreshAI();help();
   say(p?'확인이 필요한 공입니다. 보이는 경우에만 수정하세요.':'공이 보이면 화면에서 중심을 찍으세요.');return;
  }
 }
};
function graph(){
 chartSeek=null;$('graphJump').hidden=true;
 if(idx===5)return syncGraph();
 if(isAttack(idx)&&(!calibrated(s)||!s.data.ref[3]||M(s)[2]==null||M(s)[5]==null))return relativeGraph();

let sp=isAttack(idx),sets=cmp()?clips.slice(0,2):[s],series=[],all=[];
$('graphHead').textContent=sp?'고관절 높이':'공 높이와 기준 포물선';$('graphUnit').textContent=cmp()?'비행 진행률 (%) · 높이 (m)':sp?'도약 기준 시간 (초) · 높이 (m)':'릴리스 기준 시간 (초) · 높이 (m)';
gc.clearRect(0,0,1000,200);
for(let a of sets){let o=flight(a),b=o.b,g=a.data.ref[3],l=sp?(M(a)[0]??M(a)[2]):o.l,r=sp?M(a)[5]:o.r;if(!b||!(r>l)||r-l>18000||sp&&(!g||M(a)[2]==null)||!sp&&!o.ideal)continue;
let curve=[],ideal=[];for(let f=l;f<=r;f++){let x=cmp()?(sec(a,f)-sec(a,l))/o.T*100:sec(a,f)-sec(a,o.l),p=sp?hip(P(a,f)):P(a,f)[0],q=p&&{x,y:b.real(p).y-(sp?b.real(g).y:0),f,h:sp?p.h:!trusted(p)};if(q){curve.push(q);all.push(q)}if(!sp){let v={x,y:o.ideal(f).y,f};ideal.push(v);all.push(v)}}series.push([ideal,cmp()&&a.i?pink:'#e2e3f3',true],[curve,cmp()&&a.i?yellow:blue,false])}
$('graphNote').textContent=sp?'양쪽 고관절 중점과 지정한 바닥의 높이 차 · 점선은 추정 구간':cmp()?'하늘색 A · 황색 B · 각 점선은 해당 기준 궤적':'하늘색 공 중심 · 흰 점선 기준 궤적 · 네트 상단이 0 m';
if(!sp&&!cmp()&&!all.length){
 const l=M(s)[2],r=M(s)[4],origin=l!=null&&P(s,l)[0];
 if(origin&&r>l&&r-l<=18000){
  for(let f=l;f<=r;f++){
   const p=P(s,f)[0];
   if(p)all.push({x:sec(s,f)-sec(s,l),y:origin.y-p.y,f,h:!trusted(p)});
  }
  if(all.length>=2){
   series.push([all,blue,false]);
   $('graphHead').textContent='공 높이 변화 · px';
   $('graphUnit').textContent='릴리스 기준 시간 (초) · 화면 높이 차 (px)';
   $('graphNote').textContent='릴리스 높이 0 px · 점선은 추정 · 거리와 정확도는 기준점 확인 후 표시';
  }else all=[];
 }
}
if(!all.length){text(gc,sp?'도약·착지, 기준점과 양쪽 고관절을 지정하세요.':'릴리스와 공 도착 시점, 기준점과 공 중심을 지정하세요.',42,108,'#9fa3b4',22);return}
let lo=Math.min(...all.map(q=>q.x)),hi=Math.max(...all.map(q=>q.x)),bot=Math.min(...all.map(q=>q.y))-.05,top=Math.max(...all.map(q=>q.y))+.05,xy=q=>({x:84+875*(q.x-lo)/(hi-lo||1),y:155-133*(q.y-bot)/(top-bot)});
for(let j=0;j<=3;j++){let y=155-j*133/3;line(gc,{x:82,y},{x:960,y},'#393a43',1);text(gc,(bot+(top-bot)*j/3).toFixed(2),6,y+7,'#b9bbc6',19);text(gc,(lo+(hi-lo)*j/3).toFixed(cmp()?0:2),64+875*j/3,191,'#b9bbc6',19)}
for(let [curve,col,dashed] of series){curve.forEach((q,i)=>{let p=curve[i-1];if(p&&p.f===q.f-1)line(gc,xy(p),xy(q),col,dashed?2:4,dashed||p.h||q.h);if(!dashed)dot(gc,xy(q),3,q.h?yellow:col)})}
chartRange(84,959,lo,hi,t=>cmp()?t*10:frame(s,t+sec(s,M(s)[2])));
let xx=cmp()?progress*100:sec(s,s.f)-sec(s,M(s)[2]);if(xx>=lo&&xx<=hi)line(gc,xy({x:xx,y:bot}),xy({x:xx,y:top}),pink,2)}
function stats(){
let sp=isAttack(idx),h='',duration=t=>t?t.toFixed(3)+'초':'—',stat=(k,v,w='')=>'<div class="stat '+w+'"><small>'+k+'</small><b class="value">'+(v||'—')+'</b></div>';
$('metricTitle').textContent=labels[idx];$('phaseBox').hidden=cmp();$('edit').hidden=cmp();
if(idx===5){h=compareStats();$('method').textContent='타격 기준으로 두 장면을 맞춥니다. 각 시간과 각도는 원본 기준입니다.'}
else if(sp){h=stat('전체 체공시간',duration(span(s,2,5)),'wide')+stat('도약 → 타격',duration(span(s,2,4)))+stat('타격 → 착지',duration(span(s,4,5)));$('method').textContent='양발이 뜬 첫 프레임부터 첫발이 닿을 때까지 측정합니다.'}
else{for(let a of cmp()?clips.slice(0,2):[s]){let o=flight(a),pre=cmp()?labels[a.i]+' · ':'';h+=stat(pre+'정확도',o.score)+stat(pre+'비행시간',duration(o.T))+stat('목표 이탈'+(o.dir?'　'+o.dir:''),o.delta,'wide');if(o.ideal)h+='<small>유효 '+o.n+'/'+o.total+'프레임 · 범위 안 '+o.ok+' · 자동 추적 '+o.auto+'</small>'}
$('method').textContent=cmp()?'각 릴리스부터 도착까지를 0~100%로 맞춰 비교합니다.':'목표는 안테나 안쪽 0.5 m, 네트 위 0.7 m입니다. 공 지름 21 cm를 허용 오차로 적용합니다.'}
$('stats').innerHTML=h;
const o=!sp&&!cmp()&&s.n?flight(s):null;
$('nextGap').hidden=!o?.total||o.n===o.total;
if(!$('nextGap').hidden)$('nextGap').textContent='공 누락·가림 '+(o.total-o.n)+'개 · 다음 위치';
updateLoop();renderReview();renderLab();renderStudio();
$('legend').innerHTML='<span style="color:#80d8ff">● 관절'+((sp||idx===5)?' · 고관절 경로':'')+'</span><span>┄ 가림 추정 관절</span>'+((sp||idx===5)?'<span style="color:#ff8cac">━ 타격 손목</span><span>● 공</span>':'<span style="color:#ff8cac">┄ 기준 포물선</span><span style="color:#62e6ab">● 범위 안</span><span style="color:#ffd06a">● 초과</span>')}
function phases(){if(cmp())return;$('phases').innerHTML=modes().map(([k,en],i)=>'<div class="phase"><button onclick="go('+i+')">'+k+'<small>'+en+'</small><small>'+(M(s)[i]!=null?fmt(sec(s,M(s)[i])):'미지정')+'</small></button><button aria-label="'+k+' 시점 지정" onclick="mark('+i+')">＋</button></div>').join('')}
let preview=-1;
function go(i){if(busy||cmp()||!modes()[i])return;stop();if(M(s)[i]!=null)seek(M(s)[i]);else{preview=i;draw();say('원하는 시점에서 ＋를 눌러 등록하세요.')}}
function mark(i){if(!s.n||busy)return say('영상을 먼저 열어 주세요.');stop();let m=M(s);if(m.some((f,j)=>f!=null&&((j<i&&f>s.f)||(j>i&&f<s.f))))return say('앞뒤 단계와 시간 순서를 확인하세요.');checkpoint();if(isAttack(idx)&&i===4&&m[i]!==s.f){delete s.data.spin;delete s.data.contact;}m[i]=s.f;preview=-1;refresh()}
function ready(){return idx===5?pair().every(a=>a.n&&span(a,2,4)&&span(a,4,5)):cmp()?clips.slice(0,2).every(a=>a.n&&span(a,2,4)):!!s.n}
let aiming=false,showOverlays=true;
function draw(){let ok=ready();window.quickAnalyze?.cue();if(ok&&!cmp()&&s.v.seeking&&!playing&&window.quickAnalyze?.simple())return;studioCursor();drawBallStatus();
$('emptyActions').hidden=cmp();
$('analyze').hidden=$('records').hidden=!ok||cmp();
$('stage').classList.toggle('portrait',!!ok&&!cmp()&&s.v.videoHeight>s.v.videoWidth);
const portrait=$('stage').classList.contains('portrait');
const width=portrait?800:1280, height=portrait?1000:720;
if(C.width!==width||C.height!==height){C.width=width;C.height=height}
if(typeof drawJointMetrics==='function')drawJointMetrics();
$('empty').hidden=ok;$('openLabel').hidden=cmp();$('prompt').textContent=idx===5?'스파이크 A와 B를 준비하세요':cmp()?'두 백토스의 비행 구간을 지정하세요':window.quickAnalyze?.simple()?'영상 한 편으로 시작하세요':labels[idx]+' 영상을 열어 주세요';$('sub').textContent=idx===5?'각 영상에서 도약, 타격, 착지를 순서대로 지정하세요.':cmp()?'A와 B에서 각각 접촉 · 릴리스와 공 도착 시점을 등록하세요.':window.quickAnalyze?.simple()?'여러 명이 나오면 내 번호만 선택하세요.':'영상을 여기에 놓거나 기기에서 선택하세요.';$('bar').disabled=!ok;
ctx.fillStyle='#08090c';ctx.fillRect(0,0,C.width,C.height);if(ok){if(cmp()){const [a,b]=pair();view(a,0,640);view(b,640,640)}else view(s,0,C.width)}
$('name').textContent=idx===5?'타격 동기화':cmp()?'비행 구간 동기화':s.name||'영상 대기 중';$('bar').max=cmp()?1000:Math.max(1,s.n-1);$('bar').value=cmp()?progress*1000:s.f;$('time').textContent=cmp()?(progress*100).toFixed(1)+'%':fmt(sec(s,s.f))+(s.n?'  ·  '+(s.f+1)+' / '+s.n+' F':'');
$('zoom').textContent=zoom&&!cmp()&&!cameraCenter(s)?'확대 대기 · 추적 없음':'선수 확대 '+(zoom?'ON':'OFF');$('zoom').classList.toggle('on',zoom);
$('hint').textContent=busy?'추적 중 · 완료 후 자동 추정 위치를 확인하세요.':!cmp()&&s.n?(zoom&&!hip(P(s,s.f))&&!P(s,s.f)[1]&&!P(s,s.f)[8]&&!P(s,s.f)[9]?'이 프레임에 머리나 고관절을 표시하면 확대됩니다.':$('edit').open?'화면에서 '+$('point').selectedOptions[0].textContent+' 위치를 찍으세요.':''):'';
if(contactMode())$('hint').textContent='손과 공이 맞닿은 곳을 눌러 접촉점을 기록하세요.';
if(!cmp()){let i=preview>=0?preview:Math.max(0,phaseAt(s));Array.from($('phases').children).forEach((x,j)=>x.classList.toggle('active',j===i));$('coachTitle').textContent=modes()[i][0]+' · 일반 코칭';$('coachText').textContent=modes()[i][2]}if(!window.quickAnalyze?.simple()||s.data.auto&&!busy)graph()}
function refresh(){window.ballCorrection?.render();window.updatePair?.();window.quickAnalyze?.render();window.filmUI?.();window.vault?.change();if(typeof refreshAI==='function')refreshAI();stats();phases();draw();$('fps').value=s.data.fps;$('hand').value=s.data.hand;$('fps').disabled=!!s.pts;$('fpsNote').textContent=s.pts?'영상의 프레임별 표시 시각을 사용합니다.':'고정 프레임 간격으로 추정합니다. 영상 속성에 표시된 FPS를 확인하세요.'}
function frameWindow(a,f){
 const lo=sec(a,f),end=a.v.duration;
 const hi=f<a.n-1?Math.min(end,sec(a,f+1)):end;
 return {lo,hi};
}
function place(a,f,part=.5){
 a.f=clamp(Math.round(f),0,a.n-1);
 const {lo,hi}=frameWindow(a,a.f);
 if(hi>lo)a.v.currentTime=lo+part*(hi-lo);
}
function seek(f){if(!ready()||busy)return;preview=-1;if(cmp()){progress=clamp(f/1000,0,1);for(let a of pair())place(a,syncFrame(a,progress))}else place(s,f);draw()}
function stop(){if(s)delete s.reviewEnd;cancelAnimationFrame(ticket);playing=false;clips.forEach(a=>a.v.pause());$('play').textContent='▶ 재생';if(rec?.state==='recording')rec.stop()}
function loopReached(a){
 const range=a.loop;
 return range?.enabled && (a.v.ended || (range.end+1<a.n&&a.v.currentTime>=sec(a,range.end+1)));
}
function tick(){if(!playing)return;if(cmp()){let p=base+(performance.now()-clock)/1000*+$('rate').value/(idx===5&&twoViews()?viewSpan(2)+viewSpan(5):Math.max(...pair().map(a=>span(a,2,idx===5?5:4))));if(p>=1){seek(1000);stop();return}if(pair().every(a=>!a.v.seeking))seek(p*1000)}else{if(s.reviewEnd==null&&loopReached(s)){place(s,s.loop.start);if(s.v.paused)s.v.play().catch(()=>stop())}
 s.f=frame(s,s.v.currentTime);draw();if(s.reviewEnd!=null&&s.f>=s.reviewEnd){stop();return}if(s.v.ended){stop();return}}ticket=requestAnimationFrame(tick)}
function play(){if(playing)return stop();if(!ready()||busy)return;preview=-1;playing=true;$('play').textContent='Ⅱ 정지';if(cmp()){clock=performance.now();base=progress>=1?0:progress}else{if(s.reviewEnd==null&&s.loop?.enabled&&(s.f<s.loop.start||s.f>=s.loop.end))place(s,s.loop.start);
else if(s.f>=s.n-1)s.v.currentTime=0;s.v.playbackRate=+$('rate').value;s.v.play().catch(()=>stop())}tick()}
function step(n){if(busy)return;stop();if(!ready())return;if(cmp()){let a=pair()[0],f=clamp(a.f+n,M(a)[2],M(a)[idx===5?5:4]);seek(syncPosition(a,f)*1000)}else seek(s.f+n)}
function tab(i){if(busy)return;goalClip=null;stop();contactTarget=null;aiming=false;idx=i;s=cmp()?pair()[0]:clips[i];preview=-1;editHistory=[];Array.from($('tabs').children).forEach((x,j)=>x.classList.toggle('on',(i>=4?2:i)===[2,0,1,3][j]));$('edit').open=false;if(cmp()){progress=0;seek(0)}refresh()}
Array.from($('tabs').children).forEach((x,i)=>x.onclick=()=>tab([2,0,1,3][i]));
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('play').onclick=play;$('rate').onchange=()=>{if(playing&&cmp()){clock=performance.now();base=progress}s.v.playbackRate=+$('rate').value};$('bar').oninput=e=>{stop();seek(+e.target.value)};$('zoom').onclick=()=>{zoom=!zoom;draw()};$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('stage').parentNode.requestFullscreen?.().catch(()=>say('전체 화면을 지원하지 않는 브라우저입니다.'));$('guide').onclick=()=>$('info').showModal();
document.addEventListener('keydown',e=>{if(window.quickAnalyze?.simple()&&!( /^[1-6]$/.test(e.key)||e.key===' '||['ArrowLeft','ArrowRight','z'].includes(e.key))||document.querySelector('dialog[open]')||e.target.matches('select,input[type=number],textarea,[contenteditable]')||busy)return;
if(!e.ctrlKey&&!e.metaKey&&!e.altKey){
 if(e.key==='['||e.key===']')return loopPoint(e.key==='[');
 if(e.key.toLowerCase()==='l')return $('repeat').click();
}
if(e.key===' '){e.preventDefault();play()}else if(e.key.startsWith('Arrow')&&['Left','Right'].includes(e.key.slice(5))){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}else if(e.key.toLowerCase()==='z')$(e.metaKey||e.ctrlKey?'undo':'zoom').click();else if(/^[1-6]$/.test(e.key)){if(window.quickAnalyze?.simple())document.querySelectorAll('.phaseCoach button')[+e.key-1]?.click();else go(+e.key-1)}});
async function timings(file,duration,inspect){
let read=async(i,n)=>new DataView(await file.slice(i,i+n).arrayBuffer()),str=(d,i)=>String.fromCharCode(...[0,1,2,3].map(x=>d.getUint8(i+x)));
for(let pos=0;pos<file.size-8;){let h=await read(pos,16),n=h.getUint32(0),skip=8;if(n===1){n=Number(h.getBigUint64(8));skip=16}if(n<skip)return;if(str(h,4)==='moov'&&n<64000000){let d=await read(pos+skip,n-skip);
function boxes(i,end){let a={};while(i+8<=end){let z=d.getUint32(i);if(z<8||i+z>end)break;(a[str(d,i+4)]??=[]).push([i+8,i+z]);i+=z}return a}
for(let tr of boxes(0,d.byteLength).trak||[]){let md=boxes(...boxes(...tr).mdia[0]);if(str(d,md.hdlr[0][0]+8)!=='vide')continue;let p=md.mdhd[0][0],rate=d.getUint32(p+(d.getUint8(p)?20:12)),st=boxes(...boxes(...md.minf[0]).stbl[0]);
function vals(type){let arr=[];if(!st[type])return arr;let [i,e]=st[type][0],signed=type==='ctts'&&d.getUint8(i)===1;
for(i+=8;i+8<=e;i+=8){let k=d.getUint32(i),v=signed?d.getInt32(i+4):d.getUint32(i+4);if(k+arr.length>1500000)throw Error();while(k--)arr.push(v)}return arr}
let lens=vals('stts'),off=vals('ctts'),t=0,times=lens.map((v,i)=>{let x=t+(off[i]||0);t+=v;return x/rate});if(inspect)return inspect({d,st,track:boxes(...tr),boxes,str,times});let pts=times.sort((x,y)=>x-y),o=pts[0];if(pts.length&&rate>0&&Math.abs(duration-t/rate)<.05){
 // MOV edit lists can leave a sample exactly at (or past) the playable end.
 // A zero-width time interval cannot be sought. Keep all preceding indices.
 while(pts.length>1&&pts.at(-1)-o>=duration-.0001)pts.pop();
 if(pts.some((x,i)=>i&&x<=pts[i-1]))return;
 return pts.map(x=>x-o);
}}
}pos+=n}}
// Mount a muted inline preview above the fold while the main stage is hidden.
// HAVE_CURRENT_DATA and a finite timeline matter more than any one event.
function firstPicture(v,url,ms,signal){
 return new Promise((resolve,reject)=>{
  const events=['loadedmetadata','durationchange','loadeddata','canplay','playing','seeked','resize'];
  let ended=false,nudged=false;
  const since=performance.now();
  const finish=reason=>{
   if(ended)return;
   ended=true;clearTimeout(limit);clearInterval(poll);
   for(const name of events)v.removeEventListener(name,check);
   v.removeEventListener('error',failed);signal.removeEventListener('abort',cancel);
   v.pause();
   if(reason)reject(Error(reason));else resolve();
  };
  const failed=()=>finish(({1:'interrupted',2:'read',3:'decode',4:'format'})[v.error?.code]||'read');
  const cancel=()=>finish('cancel');
  const check=()=>{
   if(ended)return;
   if(v.error)return failed();
   if(v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0&&Number.isFinite(v.duration)&&v.duration>0)return finish();
   // Some mobile players stop after metadata when preload is restricted.
   if(!nudged&&v.readyState===1&&performance.now()-since>550){
    nudged=true;
    try{v.play().catch(()=>{})}catch{}
   }
  };
  const limit=setTimeout(()=>finish('timeout'),ms),poll=setInterval(check,120);
  for(const name of events)v.addEventListener(name,check);
  v.addEventListener('error',failed);signal.addEventListener('abort',cancel);
  if(signal.aborted)return cancel();
  try{if(v.src===url)v.load();else v.src=url;check()}catch{finish('read')}
 });
}
function mediaWait(promise,signal,ms){
 return new Promise((resolve,reject)=>{
  const done=(ok,value)=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);(ok?resolve:reject)(value)};
  const timer=setTimeout(()=>done(false,Error('timeout')),ms),cancel=()=>done(false,Error('cancel'));
  signal.addEventListener('abort',cancel);
  promise.then(value=>done(true,value),()=>done(false,Error('read')));
  if(signal.aborted)cancel();
 });
}
async function mediaFallback(file,signal){
 // Retry from an independent copy for short clips. Avoid base64 expansion
 // or an unbounded allocation for larger recordings. Keep the original file.
 const iso=/\.(mov|mp4|m4v)$/i.test(file.name)||/^video\/(quicktime|mp4|x-m4v)/i.test(file.type);
 const mime=iso?'video/mp4':file.type;
 if(file.size<=12*1024*1024&&typeof FileReader!=='undefined'){
  const reader=new FileReader();
  try{
   return await mediaWait(new Promise((ok,no)=>{
    reader.onerror=reader.onabort=no;reader.onload=()=>ok(reader.result);
    reader.readAsDataURL(file.slice(0,file.size,mime));
   }),signal,10000);
  }finally{if(reader.readyState===1)reader.abort()}
 }
 if(file.size<=40*1024*1024){
  const bytes=await mediaWait(file.arrayBuffer(),signal,15000);
  return URL.createObjectURL(new Blob([bytes],{type:mime}));
 }
 await mediaWait(file.slice(0,1024).arrayBuffer(),signal,10000);
 return URL.createObjectURL(file.slice(0,file.size,mime));
}
async function openVideo(file,restore=false){
 if(!file)return;
 if(busy)return say('다른 작업이 진행 중입니다. 작업이 끝난 뒤 영상을 선택해 주세요.');
 if(cmp())return say('먼저 개별 영상 탭을 선택하세요.');
 stop();
 const old=s,a=blank(idx),box=$('mediaStatus'),note=$('mediaNote'),cancel=$('cancelOpen');
 if(window.vault?.pending(old))return say('저장 대기 중입니다. 완료 후 열거나 자동 저장을 꺼 주세요.');
 if(old.n&&!confirm('현재 탭의 영상과 표시한 좌표를 교체할까요?'))return;
 const controller=new AbortController(),signal=controller.signal;
 const tell=text=>{if(note)note.textContent=text;else say(text)};
 let url,v=a.v;
 const dispose=()=>{
  v.pause();v.removeAttribute('src');v.remove();
  if(url?.startsWith('blob:'))URL.revokeObjectURL(url);
  url=null;
 };
 const attempt=async fallback=>{
  if(fallback){dispose();v=a.v=blank(a.i).v}
  v.className='decodeSource';v.setAttribute('aria-hidden','true');
  v.defaultMuted=v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');
  (box||$('stage')).prepend(v);
  url=fallback?await mediaFallback(file,signal):URL.createObjectURL(file);
  await firstPicture(v,url,12000,signal);
 };
 a.name=file.name;a.file=file;busy=true;
 try{
  if(box){box.hidden=false;box.classList.remove('failed')}
  if(cancel){cancel.hidden=false;cancel.onclick=()=>controller.abort()}
  tell('선택한 영상의 첫 화면을 여는 중입니다.');
  if(!file.size)throw Error('empty');
  try{await attempt(false)}catch(e){
   if(signal.aborted)throw Error('cancel');
   tell('첫 화면을 불러오지 못해 다른 방식으로 다시 열고 있습니다.');
   try{await attempt(true)}catch(second){
    if(signal.aborted)throw Error('cancel');
    if(e.message==='decode'&&second.message==='format')throw e;
    throw second;
   }
  }
  tell('영상 길이와 프레임을 확인하는 중입니다.');
  if(v.currentTime>.001)try{v.currentTime=0}catch{}
  a.pts=await mediaWait(timings(file,v.duration),signal,10000).catch(()=>null);
  if(signal.aborted)throw Error('cancel');
  if(a.pts)a.data.fps=+(a.pts.length/v.duration).toFixed(3);
  a.n=a.pts?.length||Math.max(1,Math.round(v.duration*30));
  v.onseeked=()=>{if(s===a||cmp())draw()};
  $('stage').prepend(v);
  if(old.file){old.v.remove();if(old.v.src.startsWith('blob:'))URL.revokeObjectURL(old.v.src)}
  s=clips[idx]=a;editHistory=[];preview=-1;aiming=false;$('edit').open=false;showOverlays=true;zoom=false;
  if(box)box.hidden=true;
  if(!restore&&window.quickAnalyze)setTimeout(()=>window.quickAnalyze.open(a),0);
  return a;
 }catch(e){
  dispose();
  if(signal.aborted){if(box)box.hidden=true;return}
  const messages={
   empty:'빈 파일이 전달됐습니다. 사진 앱에서 원본을 내려받은 뒤 다시 선택해 주세요.',
   timeout:'첫 화면을 여는 데 시간이 오래 걸려 중단했습니다. 사진에서 영상을 끝까지 재생한 뒤 다시 선택해 주세요.',
   read:'기기에서 영상 파일을 읽지 못했습니다. 파일 앱의 ‘나의 iPhone’에 저장한 사본을 선택해 주세요.',
   interrupted:'영상 열기가 중단됐습니다. 앱을 화면에 둔 상태로 다시 선택해 주세요.',
   decode:'영상 데이터를 재생하지 못했습니다. 원본이 재생되는지 확인한 뒤 H.264 MP4 사본을 시도해 주세요.',
   format:'이 브라우저에서 영상 형식을 열지 못했습니다. 원본이 재생된다면 H.264 MP4 사본을 시도해 주세요.'
  };
  if(box)box.classList.add('failed');
  tell(messages[e.message]||messages.read);
  box?.scrollIntoView({block:'nearest'});
 }finally{
  if(cancel){cancel.hidden=true;cancel.onclick=null}
  busy=false;refresh();
 }
}
// Keep the chosen File alive while the browser reads it. Clear the
// control on the next pick so the same clip can be selected again.
$('file').onclick=e=>{e.currentTarget.value=''};
$('file').onchange=e=>openVideo(e.target.files[0]);
$('stage').ondragover=e=>e.preventDefault();$('stage').ondrop=e=>{e.preventDefault();openVideo(e.dataTransfer.files[0])};$('welcome').ondrop=$('stage').ondrop;$('welcome').ondragover=$('stage').ondragover;$('reuse').onclick=()=>{let a=(isAttack(idx)&&clips[idx===2?4:2].file?clips[idx===2?4:2]:clips.find(a=>a!==s&&a.file));if(a)openVideo(a.file);else say('다른 탭에 영상을 먼저 열어 주세요.')};
$('fps').onchange=()=>{if(busy||!s.n||s.pts)return;let fps=+$('fps').value;if(fps<1||fps>240)return refresh();if((M(s).length||s.data.release!=null||s.data.apex!=null||Object.keys(s.data.points).length)&&!confirm('FPS를 변경하면 시점과 추적점이 초기화됩니다. 계속할까요?'))return refresh();s.loop=null;for(const k of ["spin","contact","steps","hands","radius","release","apex"])delete s.data[k];s.anchor=null;s.data.confirmed=false;s.data.fps=fps;s.data.marks=[];s.data.points={};editHistory=[];s.n=Math.round(s.v.duration*fps);s.f=frame(s,s.v.currentTime);refresh()};
$('hand').onchange=()=>{if(busy)return;checkpoint();delete s.data.hands;s.data.hand=+$('hand').value;refresh()};
[...joints,...refs.map((x,i)=>(i+1)+' · '+x)].forEach((x,i)=>$('point').add(new Option(x,i)));
function help(){let i=+$('point').value;$('occluded').disabled=i>=14;$('help').textContent=i>=14?'안테나 교차점 → 안테나 끝 → 네트 상단에서 안쪽 1 m 순으로 찍으세요. 스파이크는 선수 발밑 바닥도 찍으세요.':'정지한 화면에 위치를 표시하고 추적하세요. 10프레임 추적은 현재 지정된 점을 영상 패턴으로 찾습니다. 가림은 직접 체크하고, 오차가 있으면 같은 점을 다시 찍으세요.';draw()}
$('point').onchange=help;$('edit').ontoggle=help;
function setPoint(q){if(!s.n||busy||cmp())return;stop();showOverlays=true;let i=+$('point').value;checkpoint();if(i>=14){s.data.ref[i-14]=q;s.data.confirmed=false;}else{let p=s.data.points[s.f]??={};if(q){q.h=$('occluded').checked;p[i]=q}else delete p[i];if(s.data.hands&&[s.data.hand,s.data.hand-2].includes(i))delete s.data.hands[s.f]}
if(q&&((i>=14&&i<17)||($('auto').checked&&i>=1&&i<13)))$('point').value=i+1;$('occluded').checked=false;help();refresh()}
let goalClip;
$('pixelTarget').onclick=()=>{
 if(busy||cmp()||isAttack(idx)||!s.n)return;
 stop();goalClip=goalClip===s?null:s;
 if(goalClip){seek(M(s)[4]??s.f);say('영상에서 원하는 공 중심을 한 번 누르세요. 화면 거리만 계산합니다.')}
 refresh();
};
C.onclick=e=>{if(!s.n||cmp()||!s.unmap||busy)return;if(goalClip!==s&&!contactMode()&&!aiming&&!$('edit').open)return play();if(playing){stop();return}let r=C.getBoundingClientRect(),scale=Math.min(r.width/C.width,r.height/C.height),q=s.unmap((e.clientX-r.left-r.width/2)/scale+C.width/2,(e.clientY-r.top-r.height/2)/scale+C.height/2);if(q.x>=0&&q.x<s.v.videoWidth&&q.y>=0&&q.y<s.v.videoHeight){if(goalClip===s){checkpoint();s.data.goal={x:q.x,y:q.y};goalClip=null;refresh()}else if(contactMode())setContact(q);else if(aiming)selectPlayer(q);else setPoint(q)}};
$('undo').onclick=()=>{if(busy||!editHistory.length)return;s.data=JSON.parse(editHistory.pop());refresh()};$('remove').onclick=()=>setPoint(null);
const temp=document.createElement('canvas'),tc=temp.getContext('2d',{willReadFrequently:true});
function match(A,B,q,m,W,H,ball){let x=Math.round(q.x*m),y=Math.round(q.y*m),R=ball?42:18,r=ball?5:6;if(x<r||x>=W-r||y<r||y>=H-r)return;
let best=Infinity,bx,by;
function test(X,Y){if(X<r||X>=W-r||Y<r||Y>=H-r)return;let v=(X-x)**2*.02+(Y-y)**2*.02;
for(let j=-r;j<=r;j+=2)for(let i=-r;i<=r;i+=2){let u=((y+j)*W+x+i)*4,z=((Y+j)*W+X+i)*4;v+=Math.abs(A[u]-B[z])+Math.abs(A[u+1]-B[z+1])+Math.abs(A[u+2]-B[z+2]);if(v>=best)return}best=v;bx=X;by=Y}
for(let j=y-R;j<=y+R;j+=2)for(let i=x-R;i<=x+R;i+=2)test(i,j);let xx=bx,yy=by;for(let i=xx-2;i<=xx+2;i++)for(let j=yy-2;j<=yy+2;j++)test(i,j);
if(best>3*(r+1)**2*42)return;return {x:bx/m,y:by/m,a:true,h:false,...(ball?{quality:patchQuality(A,B,x,y,bx,by,r,W)}:{})}}
async function trackPoints(ballOnly=false){if(busy||!s.n||cmp())return;stop();if(!Object.keys(P(s,s.f)).length)return say('시작할 프레임에서 공이나 관절 위치를 찍어 주세요.');busy=true;checkpoint();let v=s.v,W=temp.width=Math.min(800,v.videoWidth),m=W/v.videoWidth,H=temp.height=Math.round(v.videoHeight*m),grab=()=>{tc.drawImage(v,0,0,W,H);return tc.getImageData(0,0,W,H).data},a=grab(),lost=0;
try{let end=Math.min(s.n-1,s.f+10);while(s.f<end){let p=P(s,s.f);await new Promise((ok,no)=>{let id=setTimeout(no,3500);v.addEventListener('seeked',()=>{clearTimeout(id);ok()},{once:true});place(s,s.f+1)});let b=grab(),n=s.data.points[s.f]??={};for(let k of Object.keys(p)){if(n[k]||p[k].h||(ballOnly&&k!=='0')||(k==='0'&&!trusted(p[k])))continue;let q=match(a,b,p[k],m,W,H,k==='0');if(q)n[k]=q;else lost++}a=b;if(!Object.keys(n).length||((ballOnly||p[0])&&!trusted(n[0])))break}say(lost?'일부 점을 놓쳤습니다. 위치를 다시 지정하세요.':'추정 좌표를 한 프레임씩 확인하세요.')}catch{say('추적이 멈췄습니다. 시점을 다시 선택하세요.')}finally{busy=false;refresh()}};
$('track').onclick=()=>trackPoints();
function download(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
$('save').onclick=()=>{if(s.n&&!busy&&!cmp())download(new Blob([JSON.stringify(snapshot())],{type:'application/json'}),'VolleyLab-'+labels[idx]+'.json')};
$('load').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||busy)return;try{checkSize(file.size);restoreRecord(JSON.parse(await file.text()))}catch(err){say(err.message||'기록을 확인하세요.')}};
$('record').onclick=()=>{if(rec?.state==='recording')return stop();if(!ready()||busy)return say('영상을 먼저 열어 주세요.');stop();if(!C.captureStream||!window.MediaRecorder)return say('이 브라우저에서 녹화를 지원하지 않습니다.');try{let stream=C.captureStream(30),chunks=[],name=labels[idx],type=['video/mp4;codecs=avc1.42E01E','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));rec=new MediaRecorder(stream,type?{mimeType:type}:{});let r=rec;r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.onstop=()=>{stream.getTracks().forEach(t=>t.stop());$('record').textContent='화면 녹화';download(new Blob(chunks,{type:r.mimeType}),name+(r.mimeType.includes('mp4')?'.mp4':'.webm'))};r.start();$('record').textContent='■ 녹화 종료';play()}catch{say('브라우저의 녹화 지원 여부를 확인하세요.')}};
