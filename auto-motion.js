'use strict';
// All image data stays on device. Pixel thresholds operate on a reduced copy.
const AutoMotion=(()=>{
 const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 function detector(w,h,scale,samples=[]){
  const N=w*h,mask=new Uint8Array(N),queue=new Int32Array(N);
  let prev;
  const bg=samples.length===5?new Uint8Array(N*3):null;
  if(bg){
   const seq=new Uint8Array(5);
   for(let i=0;i<N;i++)for(let c=0;c<3;c++){
    for(let z=0;z<5;z++)seq[z]=samples[z][i*4+c];
    seq.sort();bg[i*3+c]=seq[2];
   }
  }
  return image=>{
   const rgb=image.data,out=[];
   if(bg)for(let i=0;i<N;i++){
    const j=i*4,r=rgb[j],g=rgb[j+1],b=rgb[j+2],k=i*3;
    const delta=Math.abs(r-bg[k])+Math.abs(g-bg[k+1])+Math.abs(b-bg[k+2]);
    mask[i]=delta>78&&r>122&&g>105&&r>b*.84&&g>b*.78&&r<1.48*g?1:0;
   }
   for(let pass=bg?0:1;pass<2;pass++){
   if(pass)for(let i=0;i<N;i++){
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
    if(!pass){
     const aspect=Math.max(dx/dy,dy/dx);
     if(n>=9&&r<=Math.min(w,h)*.095&&fill>=.3&&aspect<=4.6&&fill<.98){
      out.push({x:(left+dx/2)/scale,y:(top+dy/2)/scale,r:Math.sqrt(n/Math.PI)/scale,score:Math.max(.59,.97-Math.abs(fill-.73)*.47-(aspect-1)*.07),motion:true});
     }
     continue;
    }
    if(n<12||r>Math.min(w,h)*.118||dx/dy<.63||dx/dy>1.58||fill<.44||fill>.954||prev&&moved<n*.06)continue;
    const score=1-Math.abs(fill-.78)-Math.abs(dx-dy)/(dx+dy);
    if(score>.52)out.push({x:(left+dx/2)/scale,y:(top+dy/2)/scale,r:r/scale,score});
   }
   }
   prev=rgb;
   const filtered=[];
   const priority=p=>p.score+.19*Math.min(1,p.r*scale/5);
   for(const p of out.sort((a,b)=>priority(b)-priority(a))){
    if(!filtered.some(q=>dist(p,q)<Math.max(q.r,p.r)))filtered.push(p);
    if(filtered.length===26)break;
   }
   return filtered;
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
    }).filter(q=>miss<=5||q.color<.55&&q.gap<1.3&&Math.abs(Math.log(q.p.radius/r))<.31)
      .filter(q=>q.color<1.45&&q.gap<1.28+miss*.24&&q.p.radius/r>.55&&q.p.radius/r<1.8).sort((a,b)=>a.cost-b.cost);
    // Similar shirts: compare body proportions and continuation of the
    // incoming trajectory. Decline a tie instead of switching at a crossing.
    if(list.length>1&&list[1].cost-list[0].cost<.65){
     const shape=p=>[[1,8],[1,9],[8,10],[9,11],[10,12],[11,13]].map(([i,j])=>{
      const u=p.points?.[i],v=p.points?.[j];
      return trusted(u)&&trusted(v)?dist(u,v)/p.radius:null;
     });
     const base=shape(anchor);
     const old=found.get(f-direction*(miss+4));
     for(const q of list){
      const diffs=shape(q.p).flatMap((x,i)=>x!=null&&base[i]!=null?[Math.abs(x-base[i])]:[]);
      if(diffs.length>=3)q.cost+=Math.min(.52,diffs.sort((x,y)=>x-y)[Math.floor(diffs.length/2)]);
      if(old){
       const x=last.x+(last.x-old.x)*(miss+1)/3,y=last.y+(last.y-old.y)*(miss+1)/3;
       q.cost+=.6*Math.min(1,dist(q.p,{x,y})/r);
      }
     }
     list.sort((u,v)=>u.cost-v.cost);
    }
    if(!list.length||list[1]&&list[1].cost-list[0].cost<.14){
     if(++miss>12)break;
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
  if(frames.patches){
   // A hand, head or jersey can be linked for many frames. A free flight
   // must move across the image and earn independent ball votes.
   const votes=best.filter(p=>frames.patches[p.f]?.some(q=>q.prob>.65&&dist(q,p)<p.r*1.12));
   if(votes.length<Math.max(5,best.length*.55))return 0;
   if(best.some((p,i)=>{
    if(i<2)return false;
    const prev=best[i-2],u=found.get(prev.f)?.points[1],h=found.get(p.f);
    const v=h?.points[1];
    return u&&v&&dist(p,v)<h.radius*.55&&dist(prev,u)<h.radius*.55&&
     Math.hypot(p.x-v.x-prev.x+u.x,p.y-v.y-prev.y+u.y)<h.radius*.25;
   }))return 0;
   const top=best.reduce((a,b)=>a.y<b.y?a:b);
   if(Math.min(best[0].y,best.at(-1).y)-top.y<3*top.r)return 0;
   if(best.some((p,i)=>i&&dist(p,best[i-1])>4*p.r*(p.f-best[i-1].f)))return 0;
  }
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
 // Fit a rising and falling flight segment independently of the wrist detector.
 // Only measurements supported by actual pixels are kept. Short holes remain gaps.
 function arc(a,balls,found,toss=false){
  const fps=a.data.fps,step=Math.max(3,Math.round(.31*fps));
  let best=null;
  const points=balls.map(list=>list.filter(p=>p.score>=.61&&p.r>Math.min(a.v.videoWidth,a.v.videoHeight)*.004).slice(0,20));
  for(let j=step;j<balls.length-step;j+=Math.max(1,Math.floor(step/3))){
   const l=j-step,h=j+step,t0=sec(a,j),u=t0-sec(a,l),v=sec(a,h)-t0;
   if(u<=0||v<=0)continue;
   for(const b of points[j])for(const p of points[l]){
    const r=b.r;
    if(p.y<b.y+r||p.r/r<.52||p.r/r>1.9)continue;
    for(const q of points[h]){
     if(q.y<b.y+r||q.r/r<.52||q.r/r>1.9)continue;
     const vx=(q.x-p.x)/(u+v),vy=(q.y-p.y)/(u+v);
     if(Math.abs(p.x+vx*u-b.x)>r*1.4)continue;
     const g=((q.y-b.y)/v+(p.y-b.y)/u)/(u+v);
     if(g<r*12||g>r*180)continue;
     let hits=[],top,near,err=0;
     for(let f=Math.max(0,l-step*2);f<=Math.min(a.n-1,h+step*2);f++){
      const dt=sec(a,f)-t0,x=p.x+vx*(dt+u),y=b.y+(vy-g*(v-u))*dt+g*dt*dt;
      let pick,loss=1.48;
      for(const spot of points[f]){
       if(spot.r<r*.46||spot.r>r*2.05)continue;
       const d=Math.hypot(x-spot.x,y-spot.y)/r+.3*Math.abs(Math.log(spot.r/r));
       if(d<loss){pick=spot;loss=d}
      }
      if(!pick)continue;
      if(!top||top.y>pick.y)top={...pick,f};
      err+=loss;
      hits.push({...pick,f});
      if(dt<=0)continue;
      if(toss){near=f;continue}
      const player=found.get(f),face=player?.points[1];
      if(!trusted(face)||r>player.radius*.8||r<player.radius*.08)continue;
      if(pick.y<face.y&&dist(face,pick)<player.radius*2.8)near=f;
     }
     if(near==null||hits.length<Math.max(8,1.25*step)||near-top.f<3)continue;
     const segment=hits.filter(p=>p.f<=near);
     for(let n=segment.length-1;n>0;n--)if(segment[n].f-segment[n-1].f>Math.max(3,.13*fps)){segment.splice(0,n);break}
     if(!segment.some(p=>p.f===top.f))continue;
     if(segment.length<8||segment[0].y-top.y<2*r||segment.at(-1).y-top.y<2*r)continue;
     const score=segment.length-err*.42;
     if(!best||score>best.score)best={score,segment,top,near,r,vx};
    }
   }
  }
  if(!best)return;
  const {segment,r,vx}=best;
  let {near}=best;
  // A missing sample just before the face may be a blurred contact.
  // Recheck the gap against incoming velocity before accepting a face as the ball.
  if(!toss&&segment.at(-2).f===near-2&&segment.at(-3).f===near-3){
   const [u,v]=segment.slice(-3);
   const pred={x:v.x+vx/fps,y:2*v.y-u.y},face=found.get(near-1)?.points[1];
   if(face&&points[near-1].some(b=>b.y<face.y-r*2&&dist(b,pred)<r*2.4&&
    points[near].some(q=>q.r/r>.55&&q.r/r<2.8&&Math.abs(q.x-b.x-vx/fps)>r*3&&dist(q,b)<r*9&&q.y>b.y-r&&q.y<b.y+3*r))){
    segment.pop();near=best.near=v.f;
   }
  }
  // Look for an abrupt direction change close to the overhead reach.
  const last=segment.at(-1),prev=segment.at(-2);
  for(let f=near;f<=Math.min(a.n-2,near+2);f++){
   const dt=sec(a,f)-sec(a,near);
   const predicted={x:last.x+vx*dt,y:last.y+(last.y-prev.y)*dt/(sec(a,near)-sec(a,prev.f))};
   const face=found.get(f)?.points[1];
   if(!toss&&!face)continue;
   for(const b of (f===near?[last]:points[f])){
    if(dist(predicted,b)>2.6*r||!toss&&(dist(face,b)>r*9||b.y>face.y)||b.r/r<.5||b.r/r>2.6)continue;
    const out=points[f+1].find(q=>q.r/r>.55&&q.r/r<2.8&&Math.abs(q.x-b.x-vx/fps)>r*2.2&&dist(q,b)<r*9&&q.y>b.y-r&&q.y<b.y+3*r);
    if(!out)continue;
    if(f!==near)segment.push({...b,f});
    segment.push({...out,f:f+1});best.impact=f;
    // Continue only while the outgoing velocity is consistent with observed pixels.
    for(let n=f+2;n<Math.min(f+12,a.n);n++){
     const u=segment.at(-2),z=segment.at(-1);
     const dt=(sec(a,n)-sec(a,n-1))/(sec(a,n-1)-sec(a,n-2));
     const guess={x:z.x+(z.x-u.x)*dt,y:z.y+(z.y-u.y)*dt};
     const q=points[n].filter(p=>p.r>r*.48&&p.r<r*2.8&&dist(p,guess)<r*2.3)
      .sort((l,h)=>dist(l,guess)-dist(h,guess))[0];
     if(!q)break;
     segment.push({...q,f:n});
    }
    return best;
   }
  }
  return best;
 }
 // In overlapping poses, a moving head and an independently tracked ball can
 // locate the attack window. Never use these proxy bounds as ankle measurements.
 function overhead(a,found,flight){
  if(!flight)return;
  const hit=flight.impact??flight.near,face=f=>found.get(f)?.points[1];
  const range=Math.round(a.data.fps*.58),arr=[];
  for(let f=Math.max(0,hit-range);f<=Math.min(a.n-1,hit+range);f++){
   const p=face(f);if(trusted(p))arr.push({f,y:p.y});
  }
  const high=arr.filter(p=>Math.abs(sec(a,p.f)-sec(a,hit))<.16);
  if(high.length<3)return;
  const peak=high.reduce((a,b)=>a.y<b.y?a:b);
  const baseline=side=>{
   const rows=arr.filter(p=>side*(sec(a,p.f)-sec(a,peak.f))>.29).map(p=>p.y).sort((a,b)=>a-b);
   return rows.length>=3?rows[Math.floor(rows.length*.55)]:null;
  };
  const pre=baseline(-1),post=baseline(1);
  if(!pre||!post||Math.min(pre,post)-peak.y<flight.r*2.3)return;
  const elevated=arr.filter(p=>p.y<Math.min(pre,post)-Math.max(flight.r,(Math.min(pre,post)-peak.y)*.19));
  if(elevated.length<5)return;
  let take=elevated[0].f,land=elevated.at(-1).f+1;
  // If the ascent disappears behind a second body, bound it from the descent.
  // Keep this estimate separate from the measured stage times.
  const rise=sec(a,peak.f)-sec(a,take),fall=sec(a,land)-sec(a,peak.f);
  if(land<a.n&&rise<fall*.8&&fall<.55)take=frame(a,sec(a,peak.f)-fall);
  if(fall<rise*.8&&rise<.55)land=frame(a,sec(a,peak.f)+rise);
  if(take>=hit||land<=hit||land>=a.n||sec(a,land)-sec(a,take)>1.25)return;
  return {take,land,peak:peak.f,hit:flight.impact};
 }
 function analyze(a,frames,balls,at,anchor){
  const found=follow(frames,at,anchor);
  for(const [f,p] of found)a.data.points[f]=p.points;
  const safe=balls.map((list,f)=>list.filter(p=>!frames[f].some(q=>{
   const head=q.points[1];
   return head&&dist(p,head)<q.radius*.58;
  })));
  const flight=Rally.audit(a,found,arc(a,safe,found),balls.patches,anchor.radius);
  const count=flight?flight.segment.length:balls.patches?track(a,balls,found):0;
  if(flight)for(const p of flight.segment){
   (a.data.points[p.f]??={})[0]={x:+p.x.toFixed(2),y:+p.y.toFixed(2),a:true,quality:Math.round(p.score*100)};
  }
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
  const proxy=overhead(a,found,flight);
  if(proxy&&(!best||!best.near&&proxy.hit!=null)){
   const {take,land,peak,hit}=proxy;
   meta.proxy={take,land,peak};
   a.data.marks=[];a.data.apex=flight.top.f;
   if(hit!=null){meta.proxy.hit=hit}
   delete a.data.steps;delete meta.jumps;
  }
  if(!best?.near&&!proxy&&!count)Rally.rescue(a,found,meta,balls.patches,anchor.radius,!best);
  if(!best?.near&&count){
   let last=a.n-1;while(last>0&&!trusted(P(a,last)[0]))last--;
   const f=release(a,frames,found,last,true);
   if(f!=null)meta.set=f;
  }
  // Bridge only a brief ambiguous interval when both endpoints agree on scale and location.
  const keys=Array.from(found.keys()).sort((x,y)=>x-y);
  let filled=0;
  for(let i=1;i<keys.length;i++){
   const l=keys[i-1],r=keys[i],p=found.get(l),q=found.get(r);
   if(r-l<2||r-l>6||sec(a,r)-sec(a,l)>.22||dist(p,q)>1.7*p.radius)continue;
   for(let f=l+1;f<r;f++){
    const group=a.data.points[f]??={},k=(sec(a,f)-sec(a,l))/(sec(a,r)-sec(a,l));
    for(let j=1;j<=13;j++){
     const u=p.points[j],v=q.points[j];
     if(!u||!v||dist(u,v)>p.radius*3)continue;
     group[j]={x:+(u.x+(v.x-u.x)*k).toFixed(1),y:+(u.y+(v.y-u.y)*k).toFixed(1),a:true,h:true,filled:true};
    }
    if(hip(group)||group[1])filled++;
   }
  }
  if(filled)meta.filled=filled;
  if(meta.proxy){
   const {take,land}=meta.proxy;
   for(let f=take;f<=land;f++){
    const p=P(a,f);
    // A second person's planted feet cannot establish contact or flight.
    for(let j=4;j<=13;j++)if(p[j]?.a)delete p[j];
   }
  }
  return meta;
 }
 return {detector,shirt,featured,follow,track,analyze,arc,overhead};
})();
