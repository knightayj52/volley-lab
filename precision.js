'use strict';
const Precision=(()=>{
 const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 const median=v=>v.sort((x,y)=>x-y)[v.length>>1];
 // Follow the outgoing branch using recent velocity, including changes in
 // scale. Stop on a second missed observation or at the image boundary.
 function extend(path,patches,r,hit,fps){
  const result=path.slice();
  if(!patches||hit==null||!result.length||result.at(-1).f-hit<3)return result;
  let miss=0;
  for(let f=result.at(-1).f+1;f<patches.length&&f-hit<=fps*3;f++){
   const last=result.at(-1),base=result[Math.max(0,result.length-5)];
   if(base.f<hit||last.f===base.f)break;
   const t=(f-last.f)/(last.f-base.f),dx=last.x-base.x,dy=last.y-base.y;
   const pred={x:last.x+dx*t,y:last.y+dy*t};
   if(Math.hypot(dx,dy)<.21*r)break;
   let best,cost=1;
   for(const p of patches[f]||[]){
    const d=gap(p,pred)/r;
    if(d>.43+.12*miss||p.contrast<.21||((p.x-last.x)*dx+(p.y-last.y)*dy)<-.12*r*r)continue;
    const v=d-.68*p.contrast-.045*p.prob;
    if(v<cost){best=p;cost=v}
   }
   if(!best){if(++miss>1)break;continue}
   miss=0;result.push({...best,f});
  }
  return result;
 }
 function pathOf(a){
  return Object.entries(a.data.points).filter(([,p])=>p[0]).map(([i,p])=>({...p[0],f:+i})).sort((u,v)=>u.f-v.f);
 }
 function append(a,meta,patches,r){
  const hit=meta.proxy?.hit??a.data.marks[4],old=pathOf(a);
  if(!old.length||hit==null||!P(a,hit)[0])return;
  const path=extend(old,patches,r,hit,a.data.fps);
  for(const p of path.slice(old.length))(a.data.points[p.f]??={})[0]={x:p.x,y:p.y,a:true};
  meta.balls=path.length;
 }
 // In a close crossing the pose model tends to select a standing person
 // behind the attacker. Mask surrounding bodies and compare independent crops.
 function consensus(groups,spot,r){
  const keep=groups.map(g=>g.filter(q=>gap(q,spot)<r*.98&&q.radius>.49*r&&q.radius<1.43*r&&
   q.points[1].y<q.y-.54*r&&[12,13].some(k=>q.points[k]?.y>spot.y+1.45*r))
   .sort((u,v)=>gap(u,spot)-gap(v,spot))[0]).filter(Boolean);
  if(keep.length<2)return;
  const out={};
  for(let j=1;j<=13;j++){
   const all=keep.map(q=>q.points[j]).filter(Boolean);
   const pool=all.map(p=>all.filter(q=>gap(p,q)<(j>=4&&j<=7?.32:.39)*r)).sort((a,b)=>b.length-a.length)[0];
   if(!pool||pool.length<2||j>=4&&j<=7&&pool.filter(trusted).length<2)continue;
   const mid=k=>pool.reduce((s,p)=>s+p[k],0)/pool.length;
   out[j]={x:mid('x'),y:mid('y'),a:true,h:true,filled:true};
  }
  if(!out[1]||!hip(out)||!out[2]||!out[3])return;
  for(const j of [4,5,6,7,10,11,12,13]){
   if(!out[j])continue;
   if(!out[j-2]||gap(out[j],out[j-2])<r*.28||gap(out[j],out[j-2])>r*1.68)delete out[j];
  }
  if(out[12]||out[13])return out;
 }
 // Extract the lower edge of a shoe on a light court. Reject long painted
 // lines, floor shadows and isolated noisy pixels using local row support.
 function sole(img,p,r){
  const {data:d,width:w,height:h,left,top}=img;
  const pixels=(x,y)=>4*(Math.round(y)*w+Math.round(x));
  let best;
  for(const ankle of [p[12],p[13]]){
   if(!ankle)continue;
   const X=Math.round(ankle.x-left),Y=Math.round(ankle.y-top);
   const n=Math.round(.66*r),floor=[];
   for(let y=Y;y<Y+.89*r;y+=2)for(let x=X-n;x<=X+n;x+=3)floor.push(d[pixels(x,y)+1]);
   const light=floor.sort((a,b)=>a-b)[Math.floor(.8*floor.length)];
   if(!(light>144))continue;
   for(let y=Math.min(h-3,Y+Math.round(.71*r));y>=Y;y--){
    let count=0;
    for(let x=Math.max(1,X-n);x<=Math.min(w-2,X+n);x++){
     const i=pixels(x,y),v=d[i+1];
     if(v>light-45||d[i+1-4*w]>light-35||d[i+1-8*w]>light-30)continue;
     if(d[i]-v<18&&d[i+1+8*w]<light-24)continue;
     if(d[pixels(x-n,y)+1]<light-45&&d[pixels(x+n,y)+1]<light-45)continue;
     count++;
    }
    if(count>=Math.max(3,.11*r)){best=Math.max(best||0,y+top);break}
   }
  }
  return best;
 }
 // Fit the transition from nearly stationary toes to sustained lift.
 // Search independently from each side to allow for a sloping floor.
 function edge(obs,at,dir,r,fps){
  const n=Math.max(5,Math.round(fps*.22)),span=Math.round(.16*fps);
  let best;
  for(let j=-span;j<=span;j++){
   const f=at+dir*j;
   const values=Array.from({length:2*n+1},(_,k)=>({t:k-n,y:obs[f+(k-n)*dir]})).filter(p=>Number.isFinite(p.y));
   if(values.length<n*1.7||!obs[f]||!obs[f+dir])continue;
   const base=median(values.filter(p=>p.t<=0).map(q=>q.y));
   const rate=median(values.filter(p=>p.t>=2).map(p=>(base-p.y)/p.t));
   if(rate*n<r*.21||rate*n>r*1.85)continue;
   const err=values.map(p=>Math.abs(p.y-base+rate*Math.max(0,p.t)));
   const loss=err.reduce((sum,x)=>sum+Math.min(.16*r,x),0)/values.length+.035*Math.abs(j);
   if(loss>.052*r||median(err)>.05*r||Math.abs(obs[f]-base)>r*.11)continue;
   if(!best||loss<best.loss)best={f:dir>0?f+1:f,loss,rate};
  }
  return best?.f;
 }
 async function refine(a,meta,spots,r,crop,seek,background,small){
  const v=a.v,[,plant,take,,hit,land]=a.data.marks,fps=a.data.fps;
  if(r<12||r>340||!v||!spots)return;
  // Reacquire the lower body without passing uncertain joints to metrics.
  let rescued=0;
  for(const f of Object.keys(a.data.zones||{}).slice(0,Math.ceil(fps))){
   const m=spots[f];if(!m)continue;
   await seek(+f);
   const p=consensus([[6.55,1.14],[7.2,1.38],[6.8,1.64]].map(([l,t])=>crop(m.x,m.y+.73*r,l*r,{top:2.06*r,half:t*r})),m,r);
   if(p){
    Object.assign(a.data.points[f]??={},p);
    rescued++;
   }
  }
  if(rescued)meta.isolated=rescued;
  if(!meta.lift||plant==null||!take||!land||fps<18||fps>90)return;
  const tile=document.createElement('canvas'),ctx=tile.getContext('2d',{willReadFrequently:true});
  tile.width=tile.height=Math.ceil(r*11);
  const obs={};
  for(const at of [take,land]){
   const margin=Math.ceil(.42*fps);
   for(let f=Math.max(0,at-margin);f<=Math.min(a.n-1,at+margin);f++){
    const p=P(a,f),m=hip(p);if(!m||m.h||obs[f])continue;
    await seek(f);
    const left=Math.floor(m.x-5.5*r),top=Math.floor(m.y-5*r),d=tile.width;
    ctx.clearRect(0,0,d,d);ctx.drawImage(a.scanImage?.()??v,-left,-top);
    obs[f]=sole({data:ctx.getImageData(0,0,d,d).data,width:d,height:d,left,top},p,r);
   }
  }
  const start=edge(obs,take,1,r,fps),end=edge(obs,land,-1,r,fps);
  if(start>plant&&end>start&&(hit==null||start<hit&&hit<end)){
   a.data.marks[2]=start;a.data.marks[5]=end;meta.soles=true;
  }
  // Compare the flexion of each visible knee in three scales and three frames.
  const angles=[[],[]];
  for(let f=plant-1;f<=plant+1;f++){
   const m=spots[f],p=P(a,f);
   if(!m||!trusted(p[1]))continue;
   await seek(f);
   const groups=[[7.1,1.48],[6.35,1.7],[8,1.28]].map(([l,t])=>crop(m.x,m.y+.27*r,l*r,{half:t*r})
     .filter(q=>gap(q,m)<r*.55&&gap(q.points[1],p[1])<r*.52).sort((u,v)=>gap(u,m)-gap(v,m))[0]?.points);
   for(let j=8;j<=9;j++){
    const rows=groups.filter(q=>q&&[j,j+2,j+4].every(i=>trusted(q[i])&&p[i]&&gap(p[i],q[i])<.46*r))
     .map(q=>parseInt(angle(q[j],q[j+2],q[j+4]))).filter(Number.isFinite);
    if(rows.length>=2&&Math.max(...rows)-Math.min(...rows)<19)angles[j-8].push(...rows);
   }
  }
  const knees=angles.filter(g=>g.length>=6&&Math.max(...g)-Math.min(...g)<24).flat();
  if(knees.length)meta.kneeBand=[Math.min(...knees),Math.max(...knees)];
  // Only attempt a fitted arm at a verified turn. Require pixel support
  // across two spatial scales and a nearby elbow in a neighbouring frame.
  if(!meta.turn||hit==null)return;
  const k=a.data.hand,fits=[];
  for(const f of [hit-1,hit,hit+1]){
   const p=P(a,f);if(!p[0]||!p[1]||!p[k-4]||!p[k]?.h)continue;
   await seek(f);
   const {width,height}=small.node;
   small.ctx.drawImage(a.scanImage?.()??v,0,0,width,height);
   const img=small.ctx.getImageData(0,0,width,height);
   const opts=[];
   for(const factor of [.79,.87,.95]){
    const q={...p};
    Continuity.reach(img,background,small.k,q,r*factor,k);
    if(q[k]?.fit&&q[k].bounds&&gap(q[k-2],p[1])>.32*r)opts.push(q);
   }
   if(opts.length>=2&&gap(opts[0][k-2],opts.at(-1)[k-2])<.35*r)fits.push({f,q:opts[0]});
  }
  const focus=fits.find(o=>o.f===hit);
  if(focus&&fits.some(o=>o!==focus&&gap(o.q[k-2],focus.q[k-2])<r*.48)){
   for(const {f,q} of fits)for(const i of [k,k-2])P(a,f)[i]=q[i];
  }
 }
 // Re-score candidates in both directions from a user-specified image point.
 // The existing trajectory is a weak prior only where actual pixels agree.
 function pinned(a,frames,f,q,r){
  const meta=a.data.auto,hit=meta.proxy?.hit??a.data.marks[4],fps=a.data.fps;
  const head=P(a,f)[1];
  if(head&&gap(head,q)<r*.42)return;
  const seed=(frames[f]||[]).filter(p=>gap(p,q)<r*.57&&p.contrast>.16)
   .sort((x,y)=>gap(x,q)-gap(y,q)+r*.52*(y.contrast-x.contrast))[0];
  if(!seed)return;
  const orig=pathOf(a),same=P(a,f)[0]&&gap(seed,P(a,f)[0])<.54*r;
  const root={...seed,f,x:(2*seed.x+q.x)/3,y:(2*seed.y+q.y)/3};
  function branch(dir){
   let pool=[{pts:[root],cost:0}],best=pool[0];
   for(let n=1;n<fps*3.5&&pool.length;n++){
    const index=f+dir*n,next=[],prior=same&&P(a,index)[0],face=P(a,index)[1];
    if(index<0||index>=a.n)break;
    for(const track of pool){
     const {pts,cost}=track,last=pts.at(-1),base=pts[Math.max(0,pts.length-4)];
     const dt=index-last.f,dt0=last.f-base.f||1;
     const turn=hit!=null&&Math.abs(last.f-hit)<2;
     const pred={x:last.x+(last.x-base.x)*dt/dt0,y:last.y+(last.y-base.y)*dt/dt0};
     for(const p of frames[index]||[]){
      if(p.contrast<.135||face&&gap(p,face)<.52*r)continue;
      const d=gap(p,pred)/r,priorDist=prior?gap(p,prior)/r:Infinity;
      if(d>(turn||pts.length===1?3.4:.63)*Math.abs(dt)&&priorDist>.45)continue;
      if(gap(p,last)>r*3.6*Math.abs(dt))continue;
      const score=cost+Math.min(d,priorDist)*.84-.58*p.contrast-.15*p.prob-(priorDist<.4?.33:0);
      next.push({pts:[...pts,{...p,f:index}],cost:score});
     }
     if(Math.abs(dt)===1)next.push({pts,cost:cost+.48});
    }
    pool=next.sort((u,v)=>u.cost-v.cost).slice(0,6);
    const winner=pool[0];
    if(winner&&winner.pts.length>best.pts.length)best=winner;
   }
   return best.pts.slice(1);
  }
  let path=[...branch(-1).reverse(),root,...branch(1)];
  const found=new Map(Object.entries(a.data.points).map(([i,points])=>[+i,{points}]));
  const arc=Rally.flight(a,found,frames,r);
  const arcPath=arc&&extend(arc.segment,frames,r,arc.impact,fps);
  let impact=null;
  if(arcPath?.some(p=>p.f===f&&gap(p,root)<r*.46)){
   path=arcPath;impact=arc.impact;
  }else if(same&&hit!=null&&path.some(p=>p.f===hit&&P(a,hit)[0]&&gap(p,P(a,hit)[0])<.49*r)){
   impact=hit;
   // Keep distant observations of the same arc beyond the rescan window.
   path=[...orig.filter(p=>p.f<path[0].f&&p.f<hit),...path,...orig.filter(p=>p.f>path.at(-1).f&&p.f>hit)];
  }
  if(same&&impact===hit&&hit!=null){
   const first=orig[0].f,last=orig.at(-1).f;
   path=path.filter(p=>p.f>=first&&p.f<=Math.max(last,hit+Math.ceil(.24*fps)));
   if(!path.length)return;
   path=[...orig.filter(p=>p.f<path[0].f),...path,...orig.filter(p=>p.f>path.at(-1).f)];
  }
  if(path.length<7||!path.some(p=>gap(p,root)>1.45*r))return;
  if(impact==null){
   // Reject a new trajectory drifting into the body or a static object.
   const cut=dir=>{
    let i=path.findIndex(p=>p.f===f);
    for(;path[i+dir];i+=dir){
     const p=path[i+dir],b=P(a,p.f);
     if([1,2,3,8,9].some(j=>b[j]&&gap(p,b[j])<.7*r))break;
     if(path[i-4*dir]&&gap(p,path[i-4*dir])<.22*r)break;
    }
    return i;
   };
   path=path.slice(cut(-1),cut(1)+1);
   if(path.length<7||!path.some(p=>gap(p,root)>1.45*r))return;
  }
  return {path,impact};
 }
 function apply(a,result){
  const {path,impact}=result,d=a.data,m=d.auto;
  const prev=m.proxy?.hit??d.marks[4];
  for(const p of Object.values(d.points))delete p[0];
  for(const p of path)(d.points[p.f]??={})[0]={x:+p.x.toFixed(2),y:+p.y.toFixed(2),a:true};
  m.balls=path.length;m.pinned=true;delete m.bend;delete m.descent;
  delete d.spin;delete d.contact;
  if(d.apex!=null&&!P(a,d.apex)[0])delete d.apex;
  if(d.release!=null&&!P(a,d.release)[0])delete d.release;
  if(impact===prev&&impact!=null)return;
  const take=m.proxy?.take??d.marks[2],land=m.proxy?.land??d.marks[5];
  const ok=impact!=null&&take!=null&&impact>=(d.marks[3]??take)&&impact>take&&impact<land;
  m.near=false;m.turn=!!ok;
  if(m.proxy)m.proxy.hit=ok?impact:null;
  if(!m.proxy||d.marks[4]!=null)d.marks[4]=ok?impact:null;
  for(const p of Object.values(d.points))for(const j of [4,5,6,7])if(p[j]?.fit)delete p[j];
  delete d.release;delete d.apex;
 }
 return {pinned,apply,refine,extend,pathOf,append,consensus,sole,edge};
})();
