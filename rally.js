'use strict';
// Small patch classifier + temporal consistency. No user images are retained.
const Rally=(()=>{
 const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const cos=Array.from({length:12},(_,i)=>Math.cos(i*Math.PI/6));
 const sin=cos.map((_,i)=>Math.sin(i*Math.PI/6));
 function score(pix,D,W,x,y,r){
  const F=Array(16).fill(0),edge=[];
  let d=0,d2=0;
  for(let j=0;j<4;j++){
   let mean=0,sq=0;
   const R=r*[.38,.78,1.28,1.65][j];
   for(let i=0;i<12;i++){
    const m=Math.round(y+R*sin[i])*W+Math.round(x+R*cos[i]);
    const z=D[m];mean+=z;sq+=z*z;
    for(let c=0;c<3;c++){
     const v=pix[4*m+c]/255;
     if(j<2){F[c]+=v;F[c+3]+=v*v}
     if(j===0)edge.push(v);
     if(j===2)F[14]+=Math.abs(edge[i*3+c]-v)/36;
    }
    if(j<2){const v=(pix[4*m]-pix[4*m+2])/255;d+=v;d2+=v*v}
   }
   F[6+j]=mean/12;F[10+j]=Math.sqrt(Math.max(0,sq/12-(mean/12)**2));
  }
  F[15]=Math.sqrt(Math.max(0,d2/24-(d/24)**2));
  for(let i=0;i<3;i++){F[i]/=24;F[i+3]=Math.sqrt(Math.max(0,F[i+3]/24-F[i]*F[i]))}
  const [A,B,C,b]=VolleyWeights;
  let v=b;
  for(let i=0;i<C.length;i++){
   let z=B[i];for(let j=0;j<F.length;j++)z+=F[j]*A[j][i];
   v+=Math.max(0,z)*C[i];
  }
  return 1/(1+Math.exp(-v));
 }
 function stream(w,h,k,r,fps){
  const W=w+1,S=new Float32Array(W*(h+1)),D=new Float32Array(w*h);
  const queue=[],frames=[],lag=Math.max(2,Math.min(6,Math.round(fps*.14)));
  const sizes=[.19,.27,.36,.48].map(v=>Math.round(v*r*k)).filter((v,i,arr)=>v>=3&&arr.indexOf(v)===i);
  function push(f,pix){
   // The player scan walks forward from the selection and then backward.
   // Both directions provide temporal contrast. Never mix two runs.
   const last=queue.at(-1)?.f;
   if(queue.length&&(Math.abs(f-last)!==1||queue.length>1&&last-queue.at(-2).f!==f-last))queue.length=0;
   queue.push({f,pix});if(queue.length<=2*lag)return;
   const a=queue.shift().pix,b=queue.at(-1).pix,{f:n,pix:p}=queue[lag-1];
   for(let y=0,m=0;y<h;y++){
    let sum=0;
    for(let x=0;x<w;x++,m++){
     const i=m*4,t=m+y+W+1;
     const da=Math.abs(p[i]-a[i])+Math.abs(p[i+1]-a[i+1])+Math.abs(p[i+2]-a[i+2]);
     const db=Math.abs(p[i]-b[i])+Math.abs(p[i+1]-b[i+1])+Math.abs(p[i+2]-b[i+2]);
     sum+=D[m]=Math.min(1,Math.min(da,db)/165);
     S[t]=sum+S[t-W];
    }
   }
   const list=[];
   for(const rad of sizes){
    const l=Math.round(.8*rad),h2=Math.ceil(rad*1.75),step=Math.max(1,Math.floor(rad*.42));
    const mean=(m,t)=> (S[m+(t+1)*(W+1)]+S[m-t*(W+1)]-S[m-t*W+t+1]-S[m+(t+1)*W-t])/(2*t+1)**2;
    for(let y=h2;y<h-h2;y+=step)for(let x=h2;x<w-h2;x+=step){
     const m=y*W+x,v=mean(m,l);
     if(v<.21)continue;
     const contrast=v-mean(m,h2);
     if(contrast<.085)continue;
     list.push({x,y,rad,contrast});
    }
   }
   const kept=[];
   for(const q of list.sort((a,b)=>b.contrast-a.contrast)){
    if(kept.some(u=>gap(q,u)<Math.max(q.rad,u.rad)))continue;
    const prob=score(p,D,w,q.x,q.y,q.rad);
    let gold=0;
    for(let j=-q.rad;j<=q.rad;j+=2)for(let i=-q.rad;i<=q.rad;i+=2){
     const m=(q.y+j)*w+q.x+i,t=m*4;
     if(D[m]>.23&&p[t]>112&&p[t+1]>85&&p[t]-p[t+2]>35&&p[t+1]-p[t+2]>19)gold++;
    }
    kept.push({...q,prob,gold:gold/(q.rad+1)**2});
    if(kept.length===65)break;
   }
   frames[n]=kept.map(q=>({x:q.x/k,y:q.y/k,r:q.rad/k,prob:q.prob,contrast:q.contrast,gold:q.gold}));
  }
  return {push,frames};
 }
 // Verify that an overhead change of direction belongs to the selected player.
 // The apex may be outside the video. Fit both visible branches independently.
 function flight(a,found,patches,r){
  const fps=a.data.fps,L=Math.max(5,Math.round(.36*fps)),win=Math.max(8,Math.round(.68*fps));
  const candidates=patches.map((row,f)=>row?.filter(p=>{
   const head=found.get(f)?.points[1];
   return p.contrast>.155&&(!head||gap(p,head)>r*.55);
  }).slice(0,14));
  let best;
  const extend=(p,f,q,dir)=>{
   const vx=(q.x-p.x)/L,vy=(q.y-p.y)/L;
   let out=[],weight=0;
   for(let t=1;t<=win;t++){
    const i=f+dir*t,guess={x:p.x+vx*t,y:p.y+vy*t};
    let choice,cost=.53;
    for(const u of candidates[i]||[]){
     const loss=gap(u,guess)/r-.44*u.contrast-.08*u.prob;
     if(loss<cost){cost=loss;choice=u}
    }
    if(choice){
     out.push({...choice,f:i});weight+=choice.contrast+.28*choice.prob-cost;
    }else if(t-(out.length?Math.abs(out.at(-1).f-f):0)>1)break;
   }
   if(out.length>=L*.83)return {out,weight};
  };
  for(let f=L;f<a.n-L;f++){
   const head=found.get(f)?.points[1];
   if(!trusted(head))continue;
   for(const p of candidates[f]||[]){
    if(p.y>head.y-.56*r||gap(p,head)>3*r||p.contrast<.25)continue;
    const ins=(candidates[f-L]||[]).filter(q=>p.y-q.y>1.1*r&&Math.abs(p.x-q.x)<r*3.5&&q.contrast>.24);
    const outs=(candidates[f+L]||[]).filter(q=>Math.abs(p.x-q.x)>r*1.35&&q.contrast>.24);
    for(const u of ins)for(const v of outs){
     if(Math.abs(v.x+u.x-2*p.x)<r*1.5)continue;
     const before=extend(p,f,u,-1),after=extend(p,f,v,1);
     if(!before||!after)continue;
     const segment=[...before.out.reverse(),{...p,f},...after.out];
     const votes=segment.filter(s=>s.prob>.45).length;
     if(votes<3||segment.length<win*1.38)continue;
     const value=before.weight+after.weight+votes*.12;
     if(!best||value>best.value)best={segment,impact:f,value};
    }
   }
  }
  if(!best)return;
  // Extend the incoming path only from nearby, moving detections.
  const list=best.segment;
  while(list[0].f>0&&best.impact-list[0].f<fps*1.8){
   const p=list[0],d=list[5],f=p.f-1;
   const guess={x:p.x+(p.x-d.x)/(d.f-p.f),y:p.y+(p.y-d.y)/(d.f-p.f)};
   const pick=(candidates[f]||[]).filter(q=>q.y<p.y+r*.06&&gap(q,guess)<.35*r&&q.contrast>.2)
    .sort((l,h)=>gap(l,guess)-gap(h,guess)+r*(h.contrast-l.contrast)*.4)[0];
   if(!pick)break;
   list.unshift({...pick,f});
  }
  // Use the local median of the trajectories through each observed point.
  // Never invent missing measurements or smooth across the change of direction.
  for(const side of [list.filter(p=>p.f<=best.impact),list.filter(p=>p.f>=best.impact)]){
   const raw=side.map(p=>({...p}));
   for(let i=2;i<side.length-2;i++)for(const key of ['x','y']){
    const vals=[0,1,2].map(j=>(raw[i-j][key]+raw[i+j][key])/2);
    side[i][key]=vals.sort((a,b)=>a-b)[1];
   }
  }
  return best;
 }
 // Detect a bounded lift independently of a ball. A single visible ankle
 // needs sustained pelvic rise and return, plus overhead reach or a tracked ball.
 function lift(a,found,r,impact){
  const fps=a.data.fps;
  const rows=Array.from({length:a.n},(_,f)=>{
   const p=found.get(f)?.points;
   if(!p||!trusted(hip(p))||!trusted(p[1]))return;
   const leg=[12,13].map(i=>p[i]).filter(trusted);
   if(!leg.length)return;
   return {f,h:hip(p).y,y:Math.max(...leg.map(q=>q.y)),p};
  });
  const med=b=>b.sort((x,y)=>x-y)[b.length>>1];
  const band=(f,t,u)=>rows.slice(Math.max(0,f+Math.round(t*fps)),Math.min(a.n,f+Math.round(u*fps))).filter(Boolean);
  let best;
  for(const v of rows){
   if(!v||impact!=null&&Math.abs(impact-v.f)>.62*fps)continue;
   const f=v.f,b=band(f,-1.38,-.47),c=band(f,.47,1.38);
   if(b.length<5||c.length<5)continue;
   const low=side=>side.sort((x,y)=>y.y-x.y).slice(0,Math.max(4,Math.ceil(side.length*.35)));
   const left=low(b),right=low(c);
   const l=med(left.map(z=>z.y)),h=med(right.map(z=>z.y));
   const rise=Math.min(l,h)-v.y,up=Math.min(...[left,right].map(u=>med(u.map(z=>z.h))))-v.h;
   if(rise<.47*r||up<.29*r||Math.abs(l-h)>.84*r)continue;
   const core=band(f,-.1,.12);
   if(core.length<4||med(core.map(w=>w.y))>v.y+.18*r)continue;
   const edge=(dir,base)=>{
    for(let i=f;i>1&&i<a.n-2&&Math.abs(i-f)<fps*1.15;i+=dir){
     if(rows[i]?.y>=base-.165*r&&rows[i+dir]?.y>=base-.22*r)return dir<0?i+1:i;
     if(!rows[i]&&!rows[i+dir])return;
    }
   };
   const take=edge(-1,l),land=edge(1,h);
   if(take==null||land==null||land-take<.19*fps||land-take>1.92*fps||f<=take||f>=land)continue;
   const air=rows.slice(take,land).filter(Boolean);
   if(air.length<(land-take)*.8)continue;
   const arms=air.filter(u=>[6,7].some(i=>trusted(u.p[i])&&u.p[i].y<u.p[1].y));
   if(impact==null?arms.length<3:impact<=take||impact>=land)continue;
   const value=(rise+up)/r-.25*Math.abs(f-(take+land)/2)/fps;
   if(best&&best.value>=value)continue;
   const plant=band(take,-.65,0).sort((u,w)=>w.h-u.h)[0];
   if(!plant)continue;
   const starts=band(plant.f,-1.45,-.1).filter(w=>trusted(w.p[12])&&trusted(w.p[13]));
   const start=starts.sort((u,w)=>Math.abs(w.p[12].x-w.p[13].x)-Math.abs(u.p[12].x-u.p[13].x))[0];
   best={value,take,land,peak:f,plant:plant.f,start:start?.f};
  }
  return best;
 }
 // A separate torso search survives an ambiguous pose at a crossing. Only
 // display the region when we cannot reliably assign limbs to that torso.
 function lock(target,k){
  let state,shirt;
  const r=target.radius,spots={};
  function reset(){state={x:target.x,y:target.y,vx:0,vy:0,lost:0}}
  reset();
  function update(img,f,list,initial){
   const W=img.width,H=img.height,buf=img.data;
   const read=(x,y)=>{
    let color=[0,0,0],n=0;
    for(const u of [-.33,0,.33])for(const v of [-.38,0,.38]){
     const i=Math.round((x+u*r)*k),j=Math.round((y+v*r)*k);
     if(i<0||j<0||i>=W||j>=H)continue;
     for(let c=0;c<3;c++)color[c]+=buf[4*(j*W+i)+c];
     n++;
    }
    return color.map(q=>q/Math.max(1,n));
   };
   if(initial)shirt=read(target.x,target.y);
   if(!shirt||state.lost>12)return;
   const x=state.x+state.vx,y=state.y+state.vy;
   const color=(a,b)=>read(a,b).reduce((s,c,i)=>s+Math.abs(c-shirt[i]),0)/3;
   const near=list.filter(q=>gap(q,{x,y})<r*1.16&&q.radius/r>.54&&q.radius/r<1.62);
   const cost=q=>gap(q,{x,y})/r+color(q.x,q.y)/92;
   const first=near.sort((a,b)=>cost(a)-cost(b))[0];
   let q=first;
   if(!first||gap(first,{x,y})>.49*r||color(first.x,first.y)>54){
    let best=.94;
    q=null;
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
     const p={x:x+i*r*.21,y:y+j*r*.21};
     if(p.x<0||p.y<0||p.x>=W/k||p.y>=H/k)continue;
     const c=cost(p);if(c<best){q=p;best=c}
    }
   }
   if(!q){state.lost++;return}
   const weak=!q.points;
   spots[f]={x:q.x,y:q.y,h:weak};
   state={x:q.x,y:q.y,vx:.48*state.vx+.38*(q.x-state.x),vy:.48*state.vy+.38*(q.y-state.y),lost:weak?state.lost+1:0};
  }
  return {reset,update,spots};
 }
 function protect(a,meta,spots,r){
  const zones={};
  for(const [key,q] of Object.entries(spots)){
   const p=P(a,+key),l=hip(p),u=p[2],v=p[3];
   if(!l||!u||!v)continue;
   const pos={x:(u.x+v.x+2*l.x)/4,y:(u.y+v.y+2*l.y)/4};
   if(gap(pos,q)<r*(q.h?.64:.75))continue;
   zones[key]={x:q.x,y:q.y,h:true,size:r};
   for(let j=1;j<=13;j++)delete p[j];
  }
  if(!Object.keys(zones).length)return;
  a.data.zones=zones;
  meta.frames=Object.values(a.data.points).filter(p=>p[1]&&!p[1].filled).length;
  meta.filled=Object.values(a.data.points).filter(p=>p[1]?.filled).length;
 }
 function audit(a,found,flight,patches,r){
  if(!flight||!patches)return flight;
  const votes=flight.segment.filter(p=>patches[p.f]?.some(q=>q.prob>.4&&gap(p,q)<r*.56));
  if(votes.length<2)return;
  return flight;
 }
 function rescue(a,found,meta,patches,r,allowSolo){
  const path=patches&&flight(a,found,patches,r);
  const timing=lift(a,found,r,path?.impact)??(path&&lift(a,found,r));
  if(!timing||!allowSolo&&!path)return;
  const {take,land,plant,start}=timing;
  const hit=path&&path.impact>take&&path.impact<land?path.impact:null;
  if(hit!=null){
   for(const p of path.segment){
    (a.data.points[p.f]??={})[0]={x:+p.x.toFixed(2),y:+p.y.toFixed(2),a:true};
   }
   meta.balls=path.segment.length;meta.turn=true;
   // In a crowded frame a resting wrist belongs to neither the ball nor
   // necessarily the selected player's arm. Keep those angles out of reports.
   const ball=P(a,hit)[0];
   for(const k of [6,7]){
    const p=P(a,hit);
    if(p[k]&&gap(p[k],ball)>r*1.3){p[k].h=true;if(p[k-2])p[k-2].h=true}
   }
  }
  a.data.marks=[start??null,plant,take,null,hit,land];
  meta.lift=true;meta.jumps=1;
  // Avoid interpreting inconsistent left/right labels as swing mechanics.
  if(hit!=null)for(let f=take;f<=land;f++){
   const p=P(a,f);
   if(Math.abs(f-hit)<=a.data.fps*.1)for(const j of [6,7]){
    const b=P(a,hit)[0];
    if(p[j]&&gap(b,p[j])>r*1.25){p[j].h=true;if(p[j-2])p[j-2].h=true}
   }
  }
 }
 return {stream,flight,lift,lock,protect,audit,rescue};
})();
