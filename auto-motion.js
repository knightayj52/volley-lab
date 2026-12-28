'use strict';
// All image data stays on device. Pixel thresholds operate on a reduced copy.
const AutoMotion=(()=>{
 const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 function detector(w,h,scale){
  const N=w*h,mask=new Uint8Array(N),queue=new Int32Array(N);
  let prev;
  return image=>{
   const rgb=image.data,out=[];
   for(let i=0;i<N;i++){
    const j=4*i,r=rgb[j],g=rgb[j+1],b=rgb[j+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
    // White, yellow, blue and green panels. Test motion after component extraction
    // so a slowly moving circle is not split into two thin crescents.
    mask[i]=hi>140&&((lo>144&&hi-lo<72)||(r>160&&g>125&&b<g*.79&&g>r*.67)||
       (b>160&&b>r*1.5&&g>75)||(g>160&&g>r*1.4&&g>b*1.2))?1:0;
   }
   for(let i=0;i<N;i++){
    if(!mask[i])continue;
    let n=1,moved=0,left=w,right=0,top=h,bottom=0;
    queue[0]=i;mask[i]=0;
    for(let k=0;k<n;k++){
     const p=queue[k],x=p%w,y=(p/w)|0,j=4*p;
     left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
     if(prev&&Math.abs(rgb[j]-prev[j])+Math.abs(rgb[j+1]-prev[j+1])+Math.abs(rgb[j+2]-prev[j+2])>94)moved++;
     if(x&&mask[p-1]){queue[n++]=p-1;mask[p-1]=0}
     if(x<w-1&&mask[p+1]){queue[n++]=p+1;mask[p+1]=0}
     if(mask[p-w]){queue[n++]=p-w;mask[p-w]=0}
     if(mask[p+w]){queue[n++]=p+w;mask[p+w]=0}
    }
    const dx=right-left+1,dy=bottom-top+1,r=(dx+dy)/4,fill=n/(dx*dy);
    if(n<12||r>Math.min(w,h)*.118||dx/dy<.63||dx/dy>1.58||fill<.44||fill>.954||prev&&moved<n*.06)continue;
    const score=1-Math.abs(fill-.78)-Math.abs(dx-dy)/(dx+dy);
    if(score>.52)out.push({x:(left+dx/2)/scale,y:(top+dy/2)/scale,r:r/scale,score});
   }
   prev=rgb;
   return out.sort((a,b)=>b.score-a.score).slice(0,14);
  };
 }
 function shirt(p,image,scale){
  const rgb=image.data,c=[0,0,0];
  for(const u of [-.25,0,.25])for(const v of [-.25,0,.25]){
   const j=4*(clamp(Math.floor((p.y+v*p.radius)*scale),0,image.height-1)*image.width+
    clamp(Math.floor((p.x+u*p.radius)*scale),0,image.width-1));
   for(let i=0;i<3;i++)c[i]+=rgb[j+i]/9;
  }
  return c;
 }
 function featured(frames){
  let best=-1,rank=0;
  frames.forEach((list,f)=>{
   if(!list.length)return;
   const score=list.length*10+Math.min(1,Math.min(...list.map(p=>p.radius))/100)+
    Math.min(1,Math.abs(Math.sin(Math.PI*f/frames.length)))*.3;
   if(score>rank){rank=score;best=f}
  });
  return best;
 }
 function follow(frames,f0,anchor){
  const found=new Map([[f0,anchor]]);
  for(const direction of [-1,1]){
   let last=anchor,miss=0,vx=0,vy=0;
   for(let f=f0+direction;f>=0&&f<frames.length;f+=direction){
    const r=last.radius,pred={x:last.x+vx*(miss+1),y:last.y+vy*(miss+1)};
    const list=frames[f].map(p=>{
     const color=p.shirt.reduce((n,x,i)=>n+Math.abs(x-anchor.shirt[i]),0)/255;
     const gap=dist(p,pred)/r;
     return {p,cost:gap+.65*color+Math.abs(Math.log(p.radius/r)),gap,color};
    }).filter(q=>q.color<1.45&&q.gap<1.28+miss*.24&&q.p.radius/r>.55&&q.p.radius/r<1.8).sort((a,b)=>a.cost-b.cost);
    if(!list.length||list[1]&&list[1].cost-list[0].cost<.14){
     if(++miss>5)break;
     continue;
    }
    const p=list[0].p;
    vx=.5*vx+.5*(p.x-last.x)/(miss+1);vy=.5*vy+.5*(p.y-last.y)/(miss+1);
    found.set(f,p);last=p;miss=0;
   }
  }
  return found;
 }
 // Link candidates through adjacent frames. Never fabricate a point in a gap.
 function track(a,frames,found){
  let active=[];const tracks=[];
  for(const [f,list] of frames.entries()){
   const pairs=[];
   for(const tr of active){
    const q=tr.at(-1),b=tr.at(-2),dt=f-q.f;
    const pred=b?{x:q.x+(q.x-b.x)*dt/(q.f-b.f),y:q.y+(q.y-b.y)*dt/(q.f-b.f)}:q;
    for(const p of list){
     const d=dist(p,q)/q.r,e=dist(p,pred)/q.r;
     if(p.r/q.r<.6||p.r/q.r>1.62||d>8*dt||e>8*dt)continue;
     pairs.push({tr,p,cost:e+Math.abs(Math.log(p.r/q.r))*3+.4*d+dt});
    }
   }
   const used=new Set();
   for(const {tr,p} of pairs.sort((l,r)=>l.cost-r.cost)){
    if(used.has(p)||tr.at(-1).f===f)continue;
    used.add(p);tr.push({...p,f});
   }
   active=active.filter(tr=>f-tr.at(-1).f<2);
   for(const p of list)if(!used.has(p)){const tr=[{...p,f}];active.push(tr);tracks.push(tr)}
  }
  let best,rank=0;
  for(const tr of tracks){
   if(tr.length<4)continue;
   let near=false,travel=0,free=0;
   for(const p of tr){
    const player=found.get(p.f);
    travel=Math.max(travel,dist(p,tr[0])/p.r);
    if(!player)continue;
    const q=player.points;
    if(p.r<player.radius*.08||p.r>player.radius*.65)continue;
    if(dist(p,player)>player.radius*2.2)free++;
    if([6,7].some(k=>trusted(q[k])&&trusted(q[k-4])&&q[k].y<q[k-4].y&&dist(q[k],p)<player.radius*.85))near=true;
   }
   const score=tr.length+Math.min(travel,40)+free*.5;
   if(near&&free>=2&&travel>=3&&score>rank){best=tr;rank=score}
  }
  if(!best)return 0;
  for(const p of best){
   const group=a.data.points[p.f]??={};
   group[0]={x:+p.x.toFixed(2),y:+p.y.toFixed(2),a:true,quality:Math.round(p.score*100)};
  }
  return best.length;
 }
 function release(a,frames,found,until,own){
  for(let f=until-2;f>=0&&sec(a,until)-sec(a,f)<3;f--){
   const b=P(a,f)[0],next=P(a,f+1)[0],end=P(a,f+2)[0];
   if(![b,next,end].every(trusted)||!(b.y>next.y&&next.y>end.y))continue;
   for(const p of frames[f]){
    if((found.get(f)===p)!==own)continue;
    const hands=[p.points[6],p.points[7]];
    if(hands.every(q=>trusted(q)&&q.y<p.y-p.radius*.6&&dist(q,b)<p.radius*.84)&&
      hands.every(q=>dist(q,end)>dist(q,b)+p.radius*.12))return f;
   }
  }
 }
 function analyze(a,frames,balls,at,anchor){
  const found=follow(frames,at,anchor);
  for(const [f,p] of found)a.data.points[f]=p.points;
  const count=track(a,balls,found);
  let best;
  // Evaluate both arms, prioritizing a raised wrist near the moving ball.
  for(const k of [7,6]){
   a.data.hand=k;
   for(const jump of spikeReview.all(a)){
    const hit=jump.candidate[4],q=P(a,hit),player=found.get(hit);
    const near=jump.near;
    const score=player?(near?20-dist(q[0],q[k])/player.radius:0)+(player.y-q[k].y)/player.radius:0;
    if(!best||score>best.score)best={...jump,score,k,near};
   }
  }
  const meta={frames:found.size,balls:count,near:!!best?.near};
  if(best){
   a.data.hand=best.k;a.data.marks=best.candidate;
   const hit=M(a)[4],top=observedTop(a)?.f;
   if(top!=null&&best.near){
    a.data.apex=top;
    const start=release(a,frames,found,top,false);
    if(start!=null)a.data.release=start;
   }
   const steps=Lab.feet(a);
   if(steps.length)a.data.steps=steps;
   meta.jumps=best.count;
  }
  if(!best?.near&&count){
   let last=a.n-1;while(last>0&&!trusted(P(a,last)[0]))last--;
   const f=release(a,frames,found,last,true);
   if(f!=null)meta.set=f;
  }
  return meta;
 }
 return {detector,shirt,featured,follow,track,analyze};
})();
