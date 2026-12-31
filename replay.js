'use strict';
// Recovery for short, fast attacks. A visible descent is useful even when
// the ball leaves the frame before a full outgoing arc can be fitted.
const Replay=(()=>{
 const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function descent(a,patches,frames,r){
  const fps=a.data.fps,L=Math.max(4,Math.round(fps*.18));
  const rows=patches.map((row,f)=>(row||[]).filter(p=>p.contrast>.19&&p.r>=.15*r&&p.r<=.65*r&&
    !frames[f]?.some(q=>q.points[1]&&gap(q.points[1],p)<.75*q.radius)&&
    !(P(a,f)[1]&&gap(P(a,f)[1],p)<r*.78)).sort((x,y)=>(y.gold||0)-(x.gold||0)+y.contrast-x.contrast).slice(0,22));
  const good=p=>p.prob>.48||p.gold>.085;
  let best;
  for(let f=2*L;f<a.n;f++){
   // Keep the trajectory in the vicinity of the selected athlete. A gap
   // around the crossing is allowed but never assigns the other player's arms.
   let head;
   for(let d=0;d<=fps*.36&&!head;d++)head=P(a,f-d)[1]||P(a,f+d)[1];
   if(!head)continue;
   for(const p of rows[f]||[]){
    if(p.y>head.y-r*.6||p.y<head.y-r*5||Math.abs(head.x-p.x)>3.7*r)continue;
    for(const m of rows[f-L]||[]){
     if(p.y-m.y<r*1.4||Math.abs(m.x-p.x)>r*2.1)continue;
     for(const b of rows[f-2*L]||[]){
      const curve=(p.y+b.y-2*m.y)/2;
      if(p.y-b.y<2.7*r||curve<-.13*r||curve>1.6*r||Math.abs(p.x+b.x-2*m.x)>.62*r)continue;
      const segment=[];
      let votes=0,cost=0;
      for(let j=0;j<=2*L;j++){
       const t=j/L,guess={x:p.x+(b.x-p.x)*t/2,y:p.y+(b.y-p.y)*t/2+curve*t*(t-2)};
       let pick,loss=.36*r;
       for(const v of rows[f-j]||[]){
        const d=gap(guess,v);
        if(d<loss){pick=v;loss=d}
       }
       if(!pick)continue;
       segment.unshift({...pick,f:f-j});cost+=loss/r;
       if(good(pick))votes++;
      }
      if(votes<Math.max(3,L*.6)||segment.length<(2*L+1)*.76)continue;
      const score=votes*.26+segment.length*.33-cost*.4+(p.y-b.y)/r-.42*gap(head,p)/r;
      if(!best||score>best.score)best={score,segment};
     }
    }
   }
  }
  if(!best)return;
  const path=best.segment;
  // Stop after a miss. Do not extrapolate points into the video.
  for(const dir of [-1,1]){
   if(dir===-1)path.reverse();
   for(let i=0;i<fps*.48;i++){
    const p=path.at(-1),v=path.at(-4),f=p.f+dir;
    const guess={x:p.x+(p.x-v.x)*dir/(p.f-v.f),y:p.y+(p.y-v.y)*dir/(p.f-v.f)};
    const near=(rows[f]||[]).filter(q=>gap(q,guess)<.34*r&&Math.abs(q.r-p.r)<.24*r)
     .sort((u,v)=>gap(u,guess)-gap(v,guess))[0];
    if(!near||dir<0&&near.y>p.y+r*.12)break;
    path.push({...near,f});
   }
   if(dir===-1)path.reverse();
  }

  // Search for a short, coherent change of direction. A flash at the
  // net or a single pixel blob is insufficient to establish a turn.
  let out;
  for(let trim=0;trim<=2;trim++){
   const end=path.at(-1-trim);
   for(const skip of [1,2,3])for(const q of rows[end.f+skip]||[]){
    const vx=(q.x-end.x)/skip,vy=(q.y-end.y)/skip;
    if(Math.abs(vx)<.33*r*30/fps||Math.abs(vx)>2.65*r*30/fps||Math.abs(vy)>r*30/fps)continue;
    const chain=[{...q,f:end.f+skip}];
    for(let n=skip+1;n<=fps*.68;n++){
     const prev=chain.at(-1),v=chain.at(-3)||end;
     const guess={x:prev.x+(prev.x-v.x)/(prev.f-v.f),y:prev.y+(prev.y-v.y)/(prev.f-v.f)};
     const p=(rows[end.f+n]||[]).filter(p=>(p.x-prev.x)*Math.sign(vx)>.28*r*30/fps&&gap(guess,p)<(good(p)?.82:.53)*r)
      .sort((a,b)=>gap(a,guess)-gap(b,guess)+r*.38*(b.gold-a.gold))[0];
     if(!p)break;
     chain.push({...p,f:end.f+n});
    }
    const score=chain.length+chain.filter(good).length-.35*trim-.25*skip;
    if(chain.length>=2&&score>(out?.score||0)&&(chain.some(good)||chain.length>=3||gap(end,chain.at(-1))>2.25*r))
     out={chain,score,trim};
   }
  }
  if(out)path.length-=out.trim;
  const end=path.at(-1);
  return {path:path.concat(out?.chain||[]),end:end.f,turn:!!out};
 }
 function recover(a,meta,patches,frames,r){
  if(!patches||meta.balls||meta.near||meta.proxy)return;
  const result=descent(a,patches,frames,r);
  if(!result)return;
  for(const q of result.path){
   (a.data.points[q.f]??={})[0]={x:+q.x.toFixed(1),y:+q.y.toFixed(1),a:true,partial:true};
  }
  meta.balls=result.path.length;
  meta.descent=result.end;
  if(result.turn)meta.bend=result.end;
  // An unrelated early hop must not be reported as the jump for this ball.
  const marks=a.data.marks;
  if(result.turn&&marks[4]==null&&marks[5]!=null&&
    (result.end>marks[5]+.35*a.data.fps||result.end<marks[2]-.35*a.data.fps)){
   a.data.marks=[];delete meta.jumps;delete meta.lift;delete meta.soles;
   delete meta.kneeBand;delete a.data.steps;
  }
 }
 // Only used for replay framing. Never promote a movement peak to contact.
 function motion(a){
  const r=a.data.auto?.scale||a.v.videoHeight*.045,step=Math.max(2,Math.round(a.data.fps*.35));
  let peak,score=.47;
  for(let f=step;f<a.n-step;f++){
   const poses=[f-step,f,f+step].map(i=>P(a,i));
   const hips=poses.map(hip),heads=poses.map(p=>p[1]);
   if(![...hips,...heads].every(trusted))continue;
   const rise=([l,p,u])=>Math.min(l.y,u.y)-p.y;
   const value=Math.min(rise(hips),rise(heads))/r;
   if(value<=score||value>4)continue;
   const other=hip(P(a,f+1));
   if(!trusted(other)||Math.abs(other.y-hips[1].y)>.35*r)continue;
   peak=f;score=value;
  }
  return peak;
 }
 const selections=new WeakMap();
 function pick(a,f){
  if(f==null)selections.delete(a.data);
  else selections.set(a.data,f);
 }
 function focus(a){
  const m=a.data.auto,choice=selections.get(a.data);
  if(choice!=null)return {f:choice,name:'직접 고른 장면'};
  if(m?.bend!=null&&P(a,m.bend)[0])return {f:m.bend,name:'공 방향 전환 후보'};
  if(m?.descent!=null&&P(a,m.descent)[0])return {f:m.descent,name:'공 하강 구간 끝'};
  const peak=m?.proxy?.peak??motion(a);
  if(peak!=null)return {f:peak,name:'몸이 높아진 장면'};
  if(m?.pinned){
   const path=Precision.pathOf(a);
   if(path.length)return {f:path[path.length>>1].f,name:'다시 지정한 공 경로'};
  }
  return {f:Math.floor(a.n/2),name:'전체 동작',unknown:true};
 }
 function describe(a,focus){
  const m=a.data.auto||{},f=focus.f,time=i=>sec(a,i).toFixed(2)+'초';
  const ball=Precision.pathOf(a),out=ball.filter(q=>q.f>f);
  const rows=[];
  if(m.descent===f&&ball.length&&P(a,f)[0]){
   const first=ball[0].f;
   rows.push({f:first,name:'공이 내려오는 구간',detail:time(first)+'부터 '+time(f)+'까지 공이 내려왔어요. 손에 닿았는지는 확인하지 못했어요.',tip:'공이 내려올 때 마지막 두 걸음과 팔을 뒤로 보내는 시점을 비교하세요.'});
  }
  if(!focus.unknown){
   const turn=m.bend===f&&out.length&&P(a,f)[0];
   const end=out.at(-1);
   const tip=turn?'노란 선이 끝나는 장면 전후로 공과 손의 간격을 확인하세요.':'앞뒤 프레임에서 손과 공이 가장 가까워지는 순간을 확인하세요.';
   const detail=turn?'이후 '+(sec(a,end.f)-sec(a,f)).toFixed(2)+'초 동안 공이 화면 '+(end.x<P(a,f)[0].x?'왼쪽':'오른쪽')+'으로 이동했어요.':'이 장면의 손과 공 접촉은 확인하지 못했어요.';
   rows.push({f,name:focus.name,detail,tip});
  }
  return rows;
 }
 // A fast turn can happen *between* samples. At low rates, continuing
 // the descending branch by one sample can put the ball onto a face.
 // Accept an early exit only with two separate moving patches above the
 // player's head and a path that reaches an edge of the image.
 function audit(a,m,patches,frames,r){
  if(!patches||!m.balls||m.pinned||a.data.contact||!r)return;
  const fps=a.data.fps,mark=a.data.marks,hit=mark[4]??m.proxy?.hit??m.bend;
  const heads=f=>[P(a,f)[1],...(frames[f]||[]).map(q=>q.points[1])].filter(Boolean);
  const onHead=(p,f)=>heads(f).some(h=>gap(h,p)<.89*r);
  const at=f=>P(a,f)[0];
  const suspect=f=>{
   const b=at(f),h=P(a,f)[1];
   return b&&h&&(gap(b,h)<1.03*r||b.y>h.y-.56*r);
  };
  let exit;
  if(fps<24&&hit!=null&&at(hit-1)&&at(hit-2)&&suspect(hit)){
   const b=at(hit-1),c=at(hit-2),head=P(a,hit)[1],w=a.v.videoWidth;
   const fall=b.y-c.y;
   if(fall>.48*r)for(const u of patches[hit]||[]){
    if(u.contrast<.25||u.y>head.y-.92*r||onHead(u,hit))continue;
    const dx=u.x-b.x,dy=u.y-b.y;
    if(Math.abs(dx)<.68*r||Math.abs(dx)>3.5*r||dy<-.45*r||dy>1.1*fall)continue;
    for(const v of patches[hit+1]||[]){
     const vx=v.x-u.x,vy=v.y-u.y;
     if(v.contrast<.19||onHead(v,hit+1)||Math.sign(vx)!==Math.sign(dx)||
        Math.abs(vx)<1.05*r||Math.abs(vx)>5.6*r||Math.abs(vy)>.69*Math.abs(vx)||
        (vx<0?v.x:w-v.x)>1.15*r)continue;
     const t=1-dx/vx;
     if(t<-.16||t>.94)continue;
     const error=Math.abs(dy-t*fall-(1-t)*vy)/r;
     if(error>.49)continue;
     const score=u.contrast+v.contrast+.32*(u.gold+v.gold)-error-.1*Math.abs(vy/vx);
     if(!exit||score>exit.score)exit={score,u,v};
    }
   }
   if(exit){
    for(let f=hit;f<Math.min(a.n,hit+Math.ceil(fps*.75));f++)if(at(f)?.a)delete P(a,f)[0];
    for(const [k,p] of [exit.u,exit.v].entries())
     (a.data.points[hit+k]??={})[0]={x:+p.x.toFixed(1),y:+p.y.toFixed(1),a:true,partial:true,h:true};
   }
  }
  // Never bridge a head with a drawn line, or derive a contact from
  // that observation. A manual correction is always left alone.
  // A genuine ball can cross a face. Keep it only if the independently
  // tracked path enters and exits on opposite sides of the head.
  const crossing=new Set();
  for(const k of Object.keys(a.data.points)){
   const f=+k,p=at(f);
   if(!p?.a||!onHead(p,f))continue;
   for(let d=1;d<=Math.ceil(fps*.32);d++){
    const l=at(f-d),u=at(f+d);
    if(!l||!u||onHead(l,f-d)||onHead(u,f+d))continue;
    const mid={x:(l.x+u.x)/2,y:(l.y+u.y)/2};
    const curved=m.near&&Math.abs(mid.x-p.x)<.24*r&&mid.y>=p.y&&mid.y-p.y<1.18*r&&
      Math.abs(l.x-u.x)>2*r&&Array.from({length:d*2},(_,i)=>at(f-d+i)).every((b,i)=>{
       const v=at(f-d+i+1);
       return v&&b&&(v.x-b.x)*Math.sign(u.x-l.x)>.04*r;
      });
    if(gap(l,u)>1.65*r&&(gap(p,mid)<.31*r||curved)&&
      heads(f).some(h=>gap(h,p)<.89*r&&(l.x-h.x)*(u.x-h.x)+(l.y-h.y)*(u.y-h.y)<0)){
     crossing.add(f);break;
    }
   }
  }
  for(const key of Object.keys(a.data.points)){
   const f=+key,b=at(f);if(!b?.a||!onHead(b,f)||crossing.has(f))continue;
   delete P(a,f)[0];
   if(f===hit){
    if(mark[4]===f)mark[4]=null;
    if(m.proxy)m.proxy.hit=null;
    if(m.jump)m.bodyPeak=m.jump.peak;
    delete m.jump;delete m.bend;delete m.descent;delete m.turn;m.near=false;
   }
  }
  m.balls=Object.values(a.data.points).filter(p=>p[0]).length;
 }
 return {audit,recover,descent,pick,focus,describe,selected:a=>selections.get(a.data)};
})();
