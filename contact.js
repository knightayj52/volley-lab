'use strict';
// Local event recheck. A direction change in projection is not proof of impact.
const Contact=(()=>{
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const mean=arr=>arr.reduce((x,y)=>x+y,0)/arr.length;
 const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
 function turn(a,f){
  const r=a.data.auto.scale,t=i=>sec(a,i)-sec(a,f),pt=i=>P(a,i)[0];
  if(f<3||f+3>=a.n||!pt(f)||pt(f).h||!r)return;
  function fit(sign){
   const rows=[];
   for(let i=1;i<=4&&rows.length<3;i++){
    const j=f+i*sign;if(j<0||j>=a.n)break;
    const p=pt(j);if(p&&!p.h&&!p.fit&&!p.filled)rows.push({x:p.x,y:p.y,t:t(j)});
   }
   if(rows.length<2||Math.abs(rows[0].t)>.09||Math.abs(rows.at(-1).t)>.19)return;
   const m=mean(rows.map(q=>q.t)),v=mean(rows.map(q=>(q.t-m)**2));
   if(v<1e-7)return;
   const line=k=>{
    const speed=mean(rows.map(q=>(q.t-m)*q[k]))/v;
    return [mean(rows.map(q=>q[k]))-speed*m,speed];
   };
   const [x,u]=line('x'),[y,w]=line('y'),at=t=>({x:x+u*t,y:y+w*t});
   if(rows.some(q=>dist(q,at(q.t))>.22*r))return;
   return {x,y,u,w,at,s:Math.hypot(u,w)};
  }
  const l=fit(-1),h=fit(1);
  if(!l||!h||Math.min(l.s,h.s)<r*2.6||l.u*h.u+l.w*h.w>.79*l.s*h.s)return;
  const dx=l.u-h.u,dy=l.w-h.w;
  const time=((h.x-l.x)*dx+(h.y-l.y)*dy)/(dx*dx+dy*dy);
  if(time<t(f-1)||time>t(f+1)*1.2||dist(l.at(time),h.at(time))>.62*r||
     dist(pt(f),l.at(Math.min(0,time)))>.8*r)return;
  const face=P(a,f)[1],b=pt(f);
  if(!face||face.h||b.y>face.y-.6*r||dist(b,face)>3.3*r)return;
  return {time,sign:time<0?-1:1};
 }
 function capture(src,head,r){
  const d=Math.min(640,Math.ceil(7*r)),x=Math.round(head.x-d/2),y=Math.round(head.y-d*.7);
  const tile=document.createElement('canvas');tile.width=tile.height=d;
  const c=tile.getContext('2d',{willReadFrequently:true});
  c.drawImage(src,x,y,d,d,0,0,d,d);
  return {x,y,d,data:c.getImageData(0,0,d,d).data};
 }
 // Reject the stationary arm of a bystander. Check cross sections of the
 // moving sleeve/forearm inside the original, full-resolution frames.
 function outline(a,f,raw,tiles){
  const k=a.data.hand,r=a.data.auto.scale,p=P(a,f),e=p[k-2],w=p[k],s=p[k-4],b=p[0];
  if(!w?.fit||!w.bounds||!e?.fit||!s||s.h||!b||b.h||!tiles[f]||r<14||
    w.bounds[1]-w.bounds[0]>22||dist(w,b)>.8*r||dist(e,p[1])<.39*r||
    ![f-1,f+1].some(i=>P(a,i)[k]?.fit&&dist(P(a,i)[k-2],e)<r*.5))return;
  const shoulders=(raw[f]||[]).map(q=>q[k-4]).filter(q=>q?.c>.8&&dist(q,s)<.4*r);
  if(shoulders.length<2||w.y>=e.y||e.y>=s.y)return;
  const refs=[tiles[f-3],tiles[f-2],tiles[f+2],tiles[f+3]].filter(Boolean);
  if(refs.length<3)return;
  function rgb(t,x,y){
   x=Math.round(x)-t.x;y=Math.round(y)-t.y;
   if(x<0||x>=t.d||y<0||y>=t.d)return;
   const i=4*(y*t.d+x);return t.data.subarray(i,i+3);
  }
  function scan(u,v,t){
   const x=u.x+t*(v.x-u.x),y=u.y+t*(v.y-u.y);
   let n=0,m=0;
   for(let i=-Math.ceil(r*.34);i<=r*.34;i++){
    const c=rgb(tiles[f],x+i,y);if(!c||c[0]<75||c[0]<c[2]||c[0]<=c[1])continue;
    const dif=refs.map(q=>rgb(q,x+i,y)).filter(Boolean).map(q=>Math.abs(q[0]-c[0])+Math.abs(q[1]-c[1])+Math.abs(q[2]-c[2]));
    if(dif.length<3||median(dif)<57)continue;
    n++;m+=i;
   }
   if(n>=.12*r&&n<.6*r&&Math.abs(m/n)<.26*r)return {x:x+m/n,y};
  }
  const mid=[scan(s,e,.84),scan(s,e,1),scan(e,w,.16)].filter(Boolean);
  const fore=[.32,.49,.66,.8].map(t=>scan(e,w,t)).filter(Boolean);
  if(mid.length<2||fore.length<2)return;
  const elbow={x:median(mid.map(q=>q.x)),y:e.y};
  const wrist={x:median(fore.map(q=>elbow.x+(q.x-elbow.x)*(w.y-elbow.y)/(q.y-elbow.y))),y:w.y};
  if(dist(elbow,e)>.23*r||dist(wrist,w)>.3*r||dist(wrist,b)>.78*r)return;
  function angle(q){
   const l=dist(q,elbow),m=dist(wrist,elbow);
   return Math.acos(Math.max(-1,Math.min(1,(l*l+m*m-dist(q,wrist)**2)/(2*l*m))))*180/Math.PI;
  }
  const angles=[...w.bounds,...shoulders.map(angle),angle(s)];
  const lo=Math.floor(Math.min(...angles)/5)*5,hi=Math.ceil(Math.max(...angles)/5)*5;
  if(hi-lo<=30&&lo>=30&&hi>lo)return [lo,hi];
 }
 function inspect(a,frames,raw,tiles={}){
  const f=frames[4],k=a.data.hand,r=a.data.auto.scale;
  if(f==null||a.data.contact||!a.data.auto.turn&&!a.data.auto.proxy)return;
  const event=turn(a,f);if(!event)return;
  // A single missing ball bridged by pixel differences may refine the
  // review frame only when multiple independent crops also locate the hand.
  const near=i=>{
   const b=P(a,i)[0];if(!b||b.h&&!b.filled)return [];
   return (raw[i]||[]).filter(q=>[k,k+8,k-2,k-4].every(n=>q[n]?.c>=.72)&&
    q[k].y<q[k-2].y&&q[k-2].y<q[k-4].y&&dist(q[k+8],b)<.72*r&&dist(q[k],b)<r);
  };
  let hit=f;
  const j=f+event.sign,now=near(f),next=near(j);
  if(j>Math.max(frames[2],frames[3]??0)&&j<frames[5]&&next.length>=2&&now.length<2&&
    Math.abs(event.time)>.35*Math.abs(sec(a,j)-sec(a,f))&&
    next.some((q,i)=>next.some((z,l)=>i!==l&&[k,k-2,k+8].every(x=>dist(q[x],z[x])<.3*r))))hit=j;
  const hand=near(hit).length>=2;
  const band=outline(a,hit,raw,tiles);
  return {hit,other:hit===f?j:f,hand,band};
 }
 return {capture,inspect,turn,outline};
})();
