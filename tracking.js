'use strict';
// Secondary tracker uses a distinctive clothing patch. Never substitutes a different body
// merely because it is closest to the last pose.
const Continuity=(()=>{
 const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 function kit(anchor,img,k){
  const h=hip(anchor.points),r=anchor.radius*k;
  if(!trusted(h)||r<8)return;
  const W=img.width,H=img.height;
  function rgb(x,y){return img.data.subarray(4*(Math.round(y)*W+Math.round(x)),4*(Math.round(y)*W+Math.round(x))+3)}
  const pixels=[];
  for(let y=0;y<r*.55;y++)for(let x=-r*.32;x<r*.32;x++){
   const c=rgb(h.x*k+x,h.y*k+y);if(c.length===3)pixels.push(c);
  }
  const color=[0,1,2].map(i=>pixels.map(c=>c[i]).sort((a,b)=>a-b)[pixels.length>>1]);
  const [red,green,blue]=color;
  const chroma=Math.max(...color)-Math.min(...color);
  if(!(chroma>19))return;
  const tol=Math.max(16,Math.min(chroma*.59,46));
  function locate(image,prev){
   const data=image.data,step=Math.max(1,Math.round(r*.09));
   const limit=r*(2+Math.min(prev.gap,15)*.56);
   const cx=prev.x*k,cy=prev.y*k+.3*r;
   const x0=Math.max(0,Math.floor(cx-limit)),x1=Math.min(W,Math.ceil(cx+limit));
   const y0=Math.max(0,Math.floor(cy-limit)),y1=Math.min(H,Math.ceil(cy+limit));
   const hits=[];
   for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
    const n=4*(y*W+x),u=data[n]-red,v=data[n+1]-green,w=data[n+2]-blue;
    if(u*u+v*v+w*w<tol*tol*2.3&&Math.abs(u-v)+Math.abs(v-w)+Math.abs(w-u)<tol*1.8)hits.push({x,y});
   }
   if(hits.length*step*step<.085*r*r||hits.length*step*step>r*r*9)return;
   let best;
   for(let i=0;i<hits.length;i+=3){
    const t=hits[i];let x=0,y=0,n=0;
    for(const p of hits)if(Math.abs(t.x-p.x)<.6*r&&Math.abs(t.y-p.y)<.54*r){x+=p.x;y+=p.y;n++}
    if(n*step*step<.085*r*r)continue;
    x/=n;y/=n;
    const score=Math.min(1,n*step*step/(r*r*.68))-.16*Math.hypot(cx-x,cy-y)/r;
    if(!best||score>best.score)best={x:x/k,y:(y-.3*r)/k,score,n};
   }
   return best;
  }
  const init=locate(img,{...h,gap:0});
  if(!init||distance(init,h)>.55*anchor.radius||init.score<.32)return;
  let last=init,dx=0,dy=0,gap=0;
  return {reset(){last=init;dx=dy=gap=0},next(image){
   const p=locate(image,{x:last.x+dx*Math.min(4,gap+1),y:last.y+dy*Math.min(4,gap+1),gap});
   if(!p||p.score<.12||gap>16){gap++;return}
   dx=.6*dx+.4*(p.x-last.x)/(gap+1);dy=.6*dy+.4*(p.y-last.y)/(gap+1);gap=0;last=p;return p;
  }};
 }
 function bridge(trace,r,fps){
  const keys=Object.keys(trace).map(Number).sort((a,b)=>a-b);
  for(let i=1;i<keys.length;i++){
   const l=keys[i-1],u=keys[i],p=trace[l],q=trace[u];
   if(u-l>Math.min(12,Math.ceil(fps*.35))||distance(p,q)>r*Math.min(2,.72*(u-l)))continue;
   for(let f=l+1;f<u;f++){
    const t=(f-l)/(u-l);trace[f]={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,h:true};
   }
  }
 }
 // Look for a compact moving arm behind the head, above the other player's
 // shoulders. The region is evidence of movement, not an elbow landmark.
 function armRegion(img,bg,k,p,dir,r){
  const face=p[1],b=p[2],c=p[3];
  if(!face||!b||!c||!dir||bg.length<4)return;
  const x=face.x*k,y=face.y*k,s=r*k,{width:w,height:h,data}=img,hits=[];
  for(let j=Math.max(0,Math.round(y-s*.8));j<Math.min(h,y+1.44*s);j++){
   for(let i=Math.ceil(.49*s);i<s*1.46;i++){
    const u=Math.round(x+dir*i);if(u<0||u>=w)continue;
    const n=4*(j*w+u),R=data[n],G=data[n+1],B=data[n+2];
    if(R<110||G<80||R<B*1.06)continue;
    if(bg.filter(d=>Math.abs(d[n]-R)+Math.abs(d[n+1]-G)+Math.abs(d[n+2]-B)>78).length<3)continue;
    hits.push({x:u,y:j});
   }
  }
  if(hits.length<.035*s*s||hits.length>.7*s*s)return;
  const center=a=>a.sort((l,r)=>l-r)[a.length>>1];
  const u=center(hits.map(q=>q.x)),v=center(hits.map(q=>q.y));
  if(hits.filter(q=>Math.hypot(q.x-u,q.y-v)<s*.42).length<hits.length*.58)return;
  return {x:+(u/k).toFixed(1),y:+(v/k).toFixed(1),h:true};
 }
 async function recover(a,meta,trace,anchor,crop,move,notify,readArm){
  const r=anchor.radius,alt=meta.proxy;
  bridge(trace,r,a.data.fps);
  const keys=Object.keys(trace).map(Number).sort((a,b)=>a-b);
  if(!alt||keys.length<12||!trace[alt.peak])return;
  const rect={},out={},lead=Math.ceil(a.data.fps*.34);
  let direct=0,recovered=0,previous;
  const entry=trace[Math.max(0,alt.take-lead)]??trace[keys[0]];
  const dx=entry.x-trace[alt.peak].x;
  const dir=Math.abs(dx)>r?Math.sign(dx):0;
  // Keep body points only if their proportions and position agree with the selected kit.
  for(const f of keys){
   const spot=trace[f],p=P(a,f),close=f>=alt.take-lead&&f<=alt.land+lead;
   const valid=q=>{
    const m=hip(q),head=q[1];
    return m&&head&&m.y-head.y>1.15*r&&m.y-head.y<3.75*r&&distance(m,spot)<r*(close?1.13:1.32)&&Math.abs(head.x-spot.x)<1.92*r;
   };
   let q=valid(p)?p:null;
   if(!q||close){
    await move(f);
    const list=crop(spot.x,spot.y-r*.64,r*8,true).map(o=>o.points).filter(valid);
    if(!list.length&&close)list.push(...crop(spot.x,spot.y-r*.48,r*6).map(o=>o.points).filter(valid));
    if(q)list.push(q);
    const cost=b=>distance(hip(b),spot)+Math.abs((hip(b).y-b[1].y)-2.32*r)*.35+
      (previous?distance(previous,b[1])*.26:0);
    q=list.sort((l,h)=>cost(l)-cost(h))[0];
    if(q&&q!==p)recovered++;
    notify(f);
   }
   const dst={};if(p[0])dst[0]=p[0];
   if(q){
    previous=q[1];
    for(let j=1;j<=13;j++){
     if(!q[j])continue;
     const item={...q[j]};
     if((close&&(f>=alt.take-Math.round(.22*a.data.fps)||distance(hip(q),spot)>r*.58)||spot.h)&&j>=4){item.h=true;delete item.world}
     if(close&&j>=10&&distance(item,spot)>r*3.45)continue;
     dst[j]=item;
    }
    if(close&&f>=alt.take&&f<alt.hit){
     const patch=readArm(q,dir,r);
     if(patch)spot.rear=patch;
    }
    direct++;
   }
   // The patch center is tracked separately from anatomical landmarks.
   out[f]=dst;
   rect[f]={x:+spot.x.toFixed(1),y:+spot.y.toFixed(1),h:!!spot.h,...(spot.rear?{rear:spot.rear}:{})};
  }
  // Suppress abrupt swaps when a second face occupies the same box.
  for(const f of keys){
   const p=out[f],h=p[1],m=trace[f];
   if(!h||!m)continue;
   if(Math.abs(h.x-m.x)>1.36*r||Math.abs(h.y-m.y)>3.28*r||distance(hip(p),m)>r*1.04){
    for(let j=1;j<=13;j++)delete p[j];
    direct--;
   }
  }
  if(!out[alt.hit??alt.peak]?.[1]||!out[alt.peak]?.[1]||direct<keys.length*.55)return;
  for(const f of keys){
   if(out[f][1])continue;
   let l=f-1,u=f+1;while(out[l]&&!out[l][1])l--;while(out[u]&&!out[u][1])u++;
   if(!out[l]||!out[u]||u-l>Math.ceil(a.data.fps*.33))continue;
   for(let j=1;j<=13;j++){
    const b=out[l][j],e=out[u][j];if(!b||!e||distance(b,e)>3*r)continue;
    const d=(f-l)/(u-l);
    out[f][j]={x:b.x+(e.x-b.x)*d,y:b.y+(e.y-b.y)*d,h:true,a:true,filled:true};
   }
  }
  for(const [f,p] of Object.entries(out))a.data.points[f]=p;
  for(const [f,p] of Object.entries(a.data.points))if(!out[f]&&+f>keys[0]&&+f<keys.at(-1)){
   for(let j=1;j<=13;j++)delete p[j];
  }
  a.data.track=rect;
  meta.recovered=recovered;
  meta.frames=Object.values(a.data.points).filter(p=>p[1]&&!p[1].filled).length;
  meta.filled=Object.values(a.data.points).filter(p=>p[1]?.filled).length;
 }
 return {kit,distance,recover,armRegion};
})();
