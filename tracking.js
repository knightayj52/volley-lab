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
 // Independent scale checks. Require matching shoulders, head and kit before
 // comparing limbs. Overlap estimates stay hidden from direct measurements.
 function vote(dst,groups,r,spot){
  const good=groups.map(group=>group.filter(q=>q[1]&&hip(q)&&distance(q[1],dst[1])<.53*r&&distance(hip(q),spot)<r*.85)
   .sort((a,b)=>distance(a[1],dst[1])-distance(b[1],dst[1]))[0]).filter(Boolean);
  for(const k of [6,7,12,13]){
   const keys=[k-4,k-2,k];
   const rows=good.filter(q=>keys.every(j=>trusted(q[j]))&&keys.slice(1).every(j=>distance(q[j],q[j-2])<1.65*r&&distance(q[j],q[j-2])>.42*r));
   let best;
   for(const q of rows){
    const members=rows.filter(p=>keys.every(j=>distance(q[j],p[j])<.42*r)&&Math.abs(parseInt(angle(...keys.map(j=>q[j])))-parseInt(angle(...keys.map(j=>p[j]))))<17);
    if(members.length>=2&&(!best||members.length>best.length))best=members;
   }
   if(!best)continue;
   for(const j of keys.slice(1)){
    const mean=key=>best.reduce((sum,p)=>sum+p[j][key],0)/best.length;
    dst[j]={x:mean('x'),y:mean('y'),h:true,a:true,agreed:true};
   }
  }
 }
 // Fit two projected segments to moving, illuminated pixels between the
 // shoulder and ball. The ball is a constraint, never a measured wrist.
 function reach(img,bg,k,p,r,hand,pixel){
  const ball=p[0],head=p[1],sh=p[hand-4];
  if(!ball||!sh||!head||ball.y>=head.y||bg.length<4)return;
  const d=distance(ball,sh);
  if(d<1.42*r||d>3.32*r)return;
  const ux=(ball.x-sh.x)/d,uy=(ball.y-sh.y)/d;
  const support=pixel||((x,y)=>{
   const X=Math.round(x*k),Y=Math.round(y*k);
   if(X<0||X>=img.width||Y<0||Y>=img.height)return 0;
   const i=4*(Y*img.width+X),R=img.data[i],G=img.data[i+1],B=img.data[i+2];
   return +(R>103&&G>70&&R>B*1.05&&G>B*.85&&R>G&&bg.filter(v=>Math.abs(R-v[i])+Math.abs(G-v[i+1])+Math.abs(B-v[i+2])>70).length>=3);
  });
  function strip(a,b){
   let n=0;
   for(let i=1;i<=8;i++)for(let j=-2;j<=2;j++){
    const t=i/9,z=j*r*.059;
    n+=support(a.x+(b.x-a.x)*t-uy*z,a.y+(b.y-a.y)*t+ux*z);
   }
   return n/40;
  }
  let best;const shapes=[];
  for(let j=-8;j<=8;j++)for(let l=4;l<=6;l++){
   const bend=j*r*.075;
   const e={x:sh.x+ux*(d-.47*r)*l/10-uy*bend,y:sh.y+uy*(d-.47*r)*l/10+ux*bend};
   const w={x:ball.x+(e.x-ball.x)*.47*r/distance(e,ball),y:ball.y+(e.y-ball.y)*.47*r/distance(e,ball)};
   const arm=distance(e,sh),fore=distance(w,e);
   if(Math.min(arm,fore)<r*.53||Math.max(arm,fore)>r*1.46||distance(e,head)<r*.48)continue;
   const a=strip(sh,e),b=strip(e,w);
   if(a<.16||b<.37)continue;
   const score=a+b-.2*Math.abs(arm-fore)/r;
   shapes.push({score,deg:parseInt(angle(...[sh,e,w].map(q=>({...q,h:false}))))});
   if(!best||score>best.score)best={score,e,w};
  }
  if(best){
   p[hand-2]={...best.e,a:true,h:true,fit:true};
   p[hand]={...best.w,a:true,h:true,fit:true};
   const degrees=shapes.filter(q=>q.score>=best.score-.13&&Number.isFinite(q.deg)).map(q=>q.deg);
   if(degrees.length>=3&&Math.max(...degrees)-Math.min(...degrees)<=38)
    p[hand].bounds=[Math.min(...degrees),Math.max(...degrees)];
  }
 }
 // Search for independent lower-leg evidence below the selected clothing.
 // A candidate requires a moving light ankle patch, dark shoe below it,
 // and moving calf pixels above. Leave gaps when the footwear is obscured.
 function legs(img,bg,k,p,r,m,prev){
  const {width:w,height:h,data}=img;
  if(!m||!hip(p)||r*k<10||bg.length<4)return;
  const R=r*k,X=m.x*k,Y=m.y*k,step=Math.max(1,Math.round(R/12)),hits=[];
  function pixel(x,y,kind){
   x=Math.round(x);y=Math.round(y);
   if(x<0||x>=w||y<0||y>=h)return 0;
   const i=(w*y+x)*4,a=data[i],b=data[i+1],c=data[i+2];
   if(kind===0?Math.min(a,b,c)<131||Math.max(a,b,c)-Math.min(a,b,c)>56:kind===1?Math.max(a,b,c)>127:a<91||a<c*1.03||a<b)return 0;
   let n=0;
   for(const g of bg)if(Math.abs(g[i]-a)+Math.abs(g[i+1]-b)+Math.abs(g[i+2]-c)>70)n++;
   return +(n>=3);
  }
  function area(x,y,kind){
   let sum=0;
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)sum+=pixel(x+a*R*.1,y+b*R*.09,kind);
   return sum/9;
  }
  for(let j=Math.round(1.55*R);j<=R*3.15;j+=step)for(let i=-Math.round(2.35*R);i<=2.35*R;i+=step){
   const x=X+i,y=Y+j,D=Math.hypot(i,j)/R;
   if(D<1.85||D>3.52)continue;
   const sock=area(x,y-.1*R,0);
   if(sock<.55)continue;
   const shoe=Math.max(...[-.13,0,.13].map(dx=>area(x+dx*R,y+.24*R,1)));
   if(shoe<.33)continue;
   let best;
   for(let z=-10;z<=10;z++){
    const dx=Math.sin(z*.11),dy=Math.cos(z*.11);
    const u=x-dx*R*1.17,v=y-dy*R*1.17;
    if(v<Y+.42*R||Math.hypot(u-X,v-Y)>2.03*R)continue;
    const calf=[.5,.74,.95,1.14].reduce((n,t)=>n+area(x-dx*t*R,y-dy*t*R,2),0)/4;
    if(calf<.28)continue;
    const cost=Math.abs(D-2.55)*.28+Math.abs(Math.hypot(u-X,v-Y)/R-1.35)*.28;
    const score=sock+shoe+calf*1.6-cost;
    if(!best||score>best.score)best={x:x/k,y:y/k,u:u/k,v:v/k,score};
   }
   if(best)hits.push(best);
  }
  hits.sort((a,b)=>b.score-a.score);
  const picks=[];
  for(const q of hits){
   if(q.score<2.04||picks.some(v=>distance(q,v)<.55*r))continue;
   picks.push(q);if(picks.length===2)break;
  }
  const slots=[12,13];
  for(const q of picks){
   const cost=j=>distance(q,p[j]||p[j-4])+(prev?.[j]?.sole?distance(q,prev[j])*.6:0);
   slots.sort((a,b)=>cost(a)-cost(b));
   const j=slots.shift();
   p[j]={x:q.x,y:q.y,h:true,a:true,sole:true};
   p[j-2]={x:q.u,y:q.v,h:true,a:true,sole:true};
  }
 }
 function refine(out,keys,alt,r,hand,trace){
  const copy=(q,x,y)=>({...q,x:+x.toFixed(2),y:+y.toFixed(2),h:true,a:true});
  const contact=out[alt.hit];
  for(const f of keys){
   const p=out[f],m=trace[f];
   if(!p[1]||f<alt.take-3||f>alt.land+3)continue;
   const h=hip(p);
   if(h&&!m.h&&p[8].h&&p[9].h){
    const dx=clamp(m.x-h.x,-.7*r,.7*r)*.75,dy=clamp(m.y-h.y,-.55*r,.55*r)*.55;
    for(const i of [8,9])p[i]=copy(p[i],p[i].x+dx,p[i].y+dy);
   }
   for(const j of [6,7,12,13]){
    const w=p[j],el=p[j-2],root=p[j-4];
    if(!w?.h||!root||!el||w.fit||w.sole)continue;
    const bad=distance(w,el)>r*1.68||distance(el,root)>r*1.8||distance(el,root)<r*.29;
    if(bad||j>=12&&f>=alt.take&&f<=alt.land&&(!w.agreed||p[25-j]?.sole)){
     delete p[j];delete p[j-2];
    }
   }
   if(f===alt.hit&&contact?.[hand]?.fit){
    // A fit represents the striking side only. Suppress a second wrist on top of the same limb.
    const other=13-hand;
    if(p[other]&&distance(p[other],p[hand])<r*.6){delete p[other];delete p[other-2]}
   }
  }
  // Only bridge short interior gaps between independent observations.
  for(const j of [12,13])for(const f of keys){
   const p=out[f];
   if(f<alt.take||f>alt.land||!p[j-4]||p[j])continue;
   let l=f-1,u=f+1;
   while(out[l]&&!out[l][j])l--;while(out[u]&&!out[u][j])u++;
   if(!(out[l]?.[j]?.sole&&out[u]?.[j]?.sole)||u-l>5||distance(out[l][j],out[u][j])>r*1.9)continue;
   const t=(f-l)/(u-l);
   for(const i of [j,j-2]){
    const a=out[l][i],b=out[u][i];
    p[i]=copy({filled:true},a.x+t*(b.x-a.x),a.y+t*(b.y-a.y));
   }
  }
 }
 async function recover(a,meta,trace,anchor,crop,move,notify,readArm,fit){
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
    if(close&&!spot.h&&f>=alt.take-lead&&f<=alt.land+Math.round(.14*a.data.fps)){
     const groups=[[q],...[[6.6,-.14],[8,-.18]].map(([size,offset])=>crop(spot.x,spot.y+r*offset,r*size).map(b=>b.points))];
     vote(dst,groups,r,spot);
     if(f>=alt.take-3)fit(dst,r,a.data.hand,spot,out[f-1],alt.hit!=null&&Math.abs(f-alt.hit)<=Math.ceil(.06*a.data.fps));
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
  // Near impact a forearm below the chest can belong to the foreground
  // setter. Never connect an unsupported wrist to a fitted contact.
  for(const f of keys){
   const p=out[f];
   if(f<alt.take||f>alt.land)continue;
   for(const j of [6,7,12,13]){
    const w=p[j];
    if(!w?.h||w.fit||w.filled)continue;
    const collision=alt.hit!=null&&Math.abs(f-alt.hit)<=Math.ceil(.075*a.data.fps);
    if((j<=7&&collision&&j===a.data.hand)||(!w.agreed&&j>=12&&trace[f].h)){
     delete p[j];delete p[j-2];
    }
   }
  }
  refine(out,keys,alt,r,a.data.hand,trace);
  for(const [f,p] of Object.entries(out))a.data.points[f]=p;
  for(const [f,p] of Object.entries(a.data.points))if(!out[f]&&+f>keys[0]&&+f<keys.at(-1)){
   for(let j=1;j<=13;j++)delete p[j];
  }
  a.data.track=rect;
  meta.recovered=recovered;
  meta.frames=Object.values(a.data.points).filter(p=>p[1]&&!p[1].filled).length;
  meta.filled=Object.values(a.data.points).filter(p=>p[1]?.filled).length;
 }
 // Check reach against actual moving contours in original source coordinates.
 // Never use the position of a second person to complete an invisible chain.
 async function swing(a,meta,r,read){
  const z=meta.proxy,track=a.data.track,k=a.data.hand;
  if(!track||z?.hit==null||!track[z.take]||!track[z.land])return;
  const dir=Math.sign(track[z.land].x-track[z.take].x);
  if(!dir||Math.abs(track[z.land].x-track[z.take].x)<r)return;

  const lo=Math.max(0,z.take-2),hi=Math.min(a.n-1,z.land+3);
  const put=(x,y)=>({x:+x.toFixed(1),y:+y.toFixed(1),a:true,h:true,filled:true});
  const evidence=new Map();
  const order=Array.from({length:hi-lo+1},(_,i)=>lo+i);
  if(order.includes(z.hit))order.unshift(...order.splice(order.indexOf(z.hit),1));
  for(const f of order){
   const p=P(a,f),m=track[f];
   if(!p[1]||!m||!p[2]||!p[3])continue;
   const dt=sec(a,f)-sec(a,z.hit);
   const image=await read(f,m),{data,width:w,height:h}=image;
   const offset=(x,y)=>4*(Math.round(y)*w+Math.round(x));
   const foreground=(x,y)=>{
    if(x<image.left+1||x>=image.left+w-1||y<image.top+1||y>=image.top+h-1)return 0;
    const i=offset(x-image.left,y-image.top),R=data[i],G=data[i+1],B=data[i+2];
    if(!(R>101&&G>72&&R>B*1.035&&R>G&&G>B*.8))return 0;
    const bg=image.background;
    const n=(Math.floor(y*image.scale)*image.smallWidth+Math.floor(x*image.scale))*4;
    return +(bg.filter(g=>Math.abs(g[n]-R)+Math.abs(g[n+1]-G)+Math.abs(g[n+2]-B)>67).length>=3);
   };
   function strength(x,y){
    let n=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)n+=foreground(x+i*r*.09,y+j*r*.09);
    return n/9;
   }
   if(Math.abs(f-z.hit)<=3)evidence.set(f,strength);
   if(f===z.hit&&!p[k]?.fit){
    // In profile the two shoulder centres can nearly coincide. Use their
    // midpoint as a hidden root only if an independent contour supports it.
    const u=p[k-4],v=p[9-k];
    reach(null,image.background,1,p,r,k,foreground);
    if(!p[k]?.fit&&u&&v&&distance(u,v)<r){
     const mid={x:(u.x+v.x)/2,y:(u.y+v.y)/2,h:true,a:true};
     const candidate={...p,[k-4]:mid};
     reach(null,image.background,1,candidate,r,k,foreground);
     if(candidate[k]?.fit)Object.assign(p,candidate);
    }
   }
   // A dark foreground jersey does not support an exposed shin.
   for(const j of [12,13]){
    const u=p[j-2],v=p[j];if(!u||!v||!v.h)continue;
    const len=distance(m,v)/r;
    const rel=(v.x-m.x)*dir/r;
    const sample=[0,.17,.34,.51].reduce((n,t)=>n+strength(u.x+(v.x-u.x)*t,u.y+(v.y-u.y)*t),0)/4;
    if(len<1.78||len>3.61||sample<.10||f<=z.take+1&&rel>.58||f>z.hit+1&&rel<-.48){
     delete p[j];delete p[j-2];
    }
   }
   if(m.rear&&dt<-.07&&p[k]?.h&&distance(p[k],m.rear)>r*1.35){
    const other=13-k;
    if(!p[other]||!p[other].agreed){
     p[other]=p[k];p[other-2]=p[k-2];
    }
    delete p[k];delete p[k-2];
   }
   // The forearm may be folded behind the head. In that case display only
   // the observed rear patch and never manufacture an elbow angle.
   if(dt>.12){
    for(const j of [6,7]){
     if(p[j]?.h&&((p[j].x-m.x)*dir<-.62*r||distance(p[j],p[j-4])<.4*r)){delete p[j];delete p[j-2]}
    }
   }
   if(dt<-.16||dt>.145||!P(a,z.hit)[k]?.fit)continue;
   if(f===z.hit)continue;
   const head=p[1],slope=Math.max(-1.25,Math.min(1.95,dt*13+.36));
   const secondary=13-k;
   if(dt>0&&p[k]?.h&&(p[k].x-m.x)*dir<-r*.5){delete p[k];delete p[k-2]}
   let best;
   for(const sh of [p[k-4],p[secondary-4]])for(let i=-10;i<=10;i++)for(let bend=-6;bend<=6;bend++){
    const theta=slope+i*.077,b=bend*.17;
    const u=put(sh.x+dir*r*.91*Math.sin(theta-b/2),sh.y-r*.91*Math.cos(theta-b/2));
    const v=put(u.x+dir*r*.96*Math.sin(theta+b/2),u.y-r*.96*Math.cos(theta+b/2));
    if(v.x<1||v.x>image.left+w-2||v.y<1||v.y>image.top+h-2||u.x<0||u.x>image.left+w-1||u.y<0||u.y>image.top+h-1)continue;
    if(distance(u,head)<.44*r||distance(v,head)<.45*r)continue;
    const sample=(a,b)=>[.25,.5,.75,1].reduce((n,t)=>n+strength(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t),0)/4;
    const arm=sample(sh,u),fore=sample(u,v);
    if(arm<.1||fore<.38||v.x>a.v.videoWidth||v.y>a.v.videoHeight||u.x>a.v.videoWidth||u.y>a.v.videoHeight)continue;
    const score=arm+fore-.014*Math.abs(i)-.019*Math.abs(bend);
    if(!best||score>best.score)best={u,v,score};
   }
   if(best&&best.score>.78){
    p[k-2]=best.u;p[k]=best.v;
   }
  }
  // Only bridge one missing swing sample, and only where the actual
  // moving forearm supports the proposed link from both sides.
  for(const [f,sample] of evidence){
   const p=P(a,f),l=P(a,f-1),u=P(a,f+1);
   if(p[k]||f===z.hit||!l[k]||!u[k]||!l[k-2]||!u[k-2]||!p[k-4])continue;
   if(!l[k].fit&&!u[k].fit||distance(l[k],u[k])>2.7*r)continue;
   const mid=(a,b)=>put((a.x+b.x)/2,(a.y+b.y)/2);
   const e=mid(l[k-2],u[k-2]),w=mid(l[k],u[k]);
   if(distance(e,p[k-4])>1.68*r||distance(e,w)<.5*r||distance(e,w)>1.45*r)continue;
   const signal=[.1,.3,.5,.7,.9].filter(t=>sample(e.x+t*(w.x-e.x),e.y+t*(w.y-e.y))>.24);
   if(signal.length>=3){p[k-2]=e;p[k]=w}
  }
 }

 // Reject a second player's limb without forcing a side assignment in profile.
 // Decisions use an immutable neighbourhood so forward and backward checks agree.
 function guard(a,meta,r){
  const z=meta.proxy,track=a.data.track;
  if(!z||!track||!(r>0))return;
  const edits=[],dt=Math.min(2,Math.max(.65,30/a.data.fps));
  for(let f=Math.max(0,z.take-2);f<=Math.min(a.n-1,z.land+2);f++){
   const p=P(a,f),m=track[f];
   if(!m)continue;
   // Two legs crossing in a profile view cannot both be labelled from the same shoe.
   if(p[12]?.h&&p[13]?.h&&distance(p[12],p[13])<.29*r){
    const weaker=p[12].sole&&!p[13].sole?13:p[13].sole&&!p[12].sole?12:null;
    edits.push(()=>{for(const i of weaker?[weaker]:[12,13]){delete p[i];delete p[i-2]}});
   }
   for(const j of [6,7,12,13]){
    const w=p[j],e=p[j-2],root=p[j-4],leg=j>=12;
    if(!w?.h||!root||!e)continue;
    const len=distance(w,e)/r,upper=distance(e,root)/r;
    const peers=[-1,1].map(d=>{
     const q=P(a,f+d),b=track[f+d];
     if(!b)return;
     const list=(leg?[12,13]:[j]).filter(i=>q[i]&&q[i-2]&&!q[i].filled);
     return list.map(i=>({x:q[i].x+m.x-b.x,y:q[i].y+m.y-b.y})).sort((l,h)=>distance(l,w)-distance(h,w))[0];
    }).filter(Boolean);
    const jump=peers.length===2&&peers.every(q=>distance(w,q)>r*dt*(leg?.72:1.14));
    const weak=!leg&&!w.fit&&!w.filled&&!w.agreed;
    if(len<.34||len>1.8||upper<.28||upper>1.87||jump&&!w.fit||
       weak&&(m.h||peers.length<2||peers.some(q=>distance(w,q)>r*.84*dt))){
     edits.push(()=>{delete p[j];delete p[j-2]});
    }else if(leg&&peers.length===2&&!w.filled&&peers.every(q=>distance(w,q)<r*.64*dt)){
     const [u,v]=peers;
     edits.push(()=>{for(const k of ['x','y'])w[k]=+(w[k]*.6+.2*(u[k]+v[k])).toFixed(2)});
    }
   }
  }
  edits.forEach(apply=>apply());
 }
 // A detector crop may snap a bent knee onto the other leg. Test nearby
 // positions against the moving thigh and shin before reporting a range.
 function alignKnees(p,image,r){
  const {data,width,left,top,background,scale,smallWidth}=image;
  if(!p[12]||!p[13]||distance(p[12],p[13])<r*1.15)return;
  function foreground(x,y){
   const X=Math.round(x-left),Y=Math.round(y-top);
   if(X<0||Y<0||X>=width||Y>=width)return 0;
   const i=4*(Y*width+X),R=data[i],G=data[i+1],B=data[i+2];
   if(R<80||R<G+12||R<B+22||R>246)return 0;
   const t=4*(Math.floor(y*scale)*smallWidth+Math.floor(x*scale));
   return +(background.filter(g=>Math.abs(g[t]-R)+Math.abs(g[t+1]-G)+Math.abs(g[t+2]-B)>81).length>=3);
  }
  for(const j of [12,13]){
   const hip=p[j-4],k=p[j-2],ankle=p[j],other=p[25-j];
   if(!trusted(hip)||!k?.agreed||!ankle.agreed||k.filled||ankle.filled)continue;
   function score(q){
    const a=distance(q,hip)/r,b=distance(q,ankle)/r;
    if(Math.min(a,b)<.75||Math.max(a,b)>1.72||distance(q,other)<.65*b*r)return -1;
    let n=0;
    for(const v of [hip,ankle]){
     for(const t of [0,.18,.36,.54]){
      const x=q.x+(v.x-q.x)*t,y=q.y+(v.y-q.y)*t;
      for(const [dx,dy] of [[0,0],[.12,0],[-.12,0],[0,.12],[0,-.12]])n+=foreground(x+r*dx,y+r*dy);
     }
    }
    return n-7*distance(k,q)/r-3*Math.abs(a-b);
   }
   let winner=k,max=score(k),initial=max;
   for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++){
    const q={...k,x:k.x+x*r*.082,y:k.y+y*r*.082};
    const value=score(q);if(value>max){winner=q;max=value}
   }
   if(max>=22&&max-initial>=3)p[j-2]={...k,x:.65*k.x+.35*winner.x,y:.5*(k.y+winner.y)};
  }
 }
 // A dark shoe against a light court produces a lower edge. Require a lighter
 // ankle above it, nearby foreground motion, and continuity across the floor.
 function shoeEdge(image,m,r){
  const {left,top,data,width:w,height:h,background,scale,smallWidth}=image;
  const luma=(x,y)=>{
   x=Math.round(x-left);y=Math.round(y-top);
   if(x<0||x>=w||y<0||y>=h)return 128;
   const i=4*(y*w+x);
   return (data[i]+2*data[i+1]+data[i+2])/4;
  };
  const step=Math.max(1,Math.round(r/17)),rows=[];
  for(let x=Math.round(m.x-1.86*r);x<m.x+1.76*r;x+=step){
   for(let y=Math.round(m.y+1.95*r);y<m.y+3.62*r;y+=step){
    const a=luma(x,y);
    if(a>118||luma(x,y+.19*r)<145||luma(x,y+.19*r)-a<50)continue;
    const i=4*(Math.floor(y*scale)*smallWidth+Math.floor(x*scale));
    if(background.filter(b=>(b[i]+2*b[i+1]+b[i+2])/4-a>40).length<3)continue;
    let shoe=0,sock=0;
    for(const dx of [-.2,-.1,0,.1,.2]){
     const u=x+dx*r;
     if(luma(u,y-.08*r)<122&&luma(u,y+.2*r)>138)shoe++;
     if(luma(u,y-.57*r)>133&&luma(u,y-.75*r)>123)sock++;
    }
    if(shoe<3||sock<2)continue;
    rows.push({x,y,score:shoe+sock-.48*Math.abs(x-m.x)/r-.4*Math.abs((y-m.y)/r-2.9)});
   }
  }
  const best=rows.sort((a,b)=>b.score-a.score)[0];
  if(!best)return;
  const nearby=rows.filter(q=>Math.abs(q.x-best.x)<.56*r&&Math.abs(q.y-best.y)<.35*r);
  if(nearby.length<4||Math.max(...nearby.map(q=>q.x))-Math.min(...nearby.map(q=>q.x))<.19*r)return;
  return {x:best.x,y:Math.max(...nearby.map(q=>q.y))};
 }
 // At push-off the sock may be hidden. Search only next to a previously
 // tracked shoe and only for a moving edge with clear floor below it.
 function risingEdge(image,base,r){
  const {left,top,data,width,background,scale,smallWidth}=image;
  const light=(x,y)=>{
   if(x<left||y<top||x>=left+width||y>=top+width)return 128;
   const i=4*((Math.round(y)-top)*width+Math.round(x)-left);
   return (data[i]+2*data[i+1]+data[i+2])/4;
  };
  const pts=[];
  for(let x=base.x-Math.floor(.46*r);x<=base.x+.7*r;x++){
   for(let y=base.y+Math.ceil(.1*r);y>=base.y-1.4*r;y--){
    const l=light(x,y),i=4*(Math.floor(y*scale)*smallWidth+Math.floor(x*scale));
    if(l>114||light(x,y-.14*r)>140||light(x,y+.22*r)<143||light(x,y+.41*r)<140)continue;
    if(background.filter(b=>(b[i]+2*b[i+1]+b[i+2])/4-l>35).length<3)continue;
    pts.push({x,y});break;
   }
  }
  const solid=pts.filter(q=>pts.filter(p=>Math.abs(p.x-q.x)<.25*r&&Math.abs(p.y-q.y)<.19*r).length>=Math.max(3,.16*r));
  return solid.sort((a,b)=>b.y-a.y)[0];
 }
 function contactWindow(obs,z,r,fps){
  // Determine a separate local floor for each side of the jump. Skip weak or
  // crossing tracks, and preserve the original proxy if either end is missing.
  const find=(at,dir)=>{
   const candidates=[];
   for(let i=-Math.ceil(fps*.21);i<=Math.ceil(fps*.12);i++){
    const f=at+i*dir;
    const before=[1,2,3,4,5].map(j=>obs[f-j*dir]).filter(Boolean);
    if(before.length<3||!obs[f])continue;
    const base=before.map(q=>q.y).sort((a,b)=>a-b)[Math.floor(before.length/2)];
    const stable=before.filter(q=>Math.abs(q.y-base)<.17*r&&Math.abs(q.x-obs[f].x)<1.04*r);
    const after=[0,1,2,3].map(j=>obs[f+j*dir]).filter(Boolean);
    if(stable.length<3||after.length<2||!obs[f-dir]||Math.abs(obs[f-dir].y-base)>.22*r)continue;
    if(base-obs[f].y<.19*r||base-obs[f].y>1.23*r||base-after.at(-1).y<.39*r)continue;
    if(after.some((q,i)=>i&&(q.y>after[i-1].y+.15*r||Math.abs(q.x-after[i-1].x)>1.15*r)))continue;
    candidates.push({f:dir===1?f:f+1,base});
   }
   return candidates[0];
  };
  const l=find(z.take,1),h=find(z.land,-1);
  if(!l||!h||Math.abs(l.base-h.base)>r*.7||l.f>=z.peak||h.f<=z.peak||z.hit!=null&&(z.hit<=l.f||z.hit>=h.f))return;
  return {take:l.f,land:h.f};
 }
 async function polish(a,meta,anchor,background,small,seekFrame){
  if(!a.data.track||anchor.radius>330)return;
  const v=a.v,r=anchor.radius,tile=document.createElement('canvas'),ctx=tile.getContext('2d',{willReadFrequently:true});
  tile.width=tile.height=Math.ceil(r*12);
  const read=async(f,m)=>{
   await seekFrame(f);
   const left=Math.floor(m.x-r*6),top=Math.floor(m.y-r*7),d=tile.width;
   ctx.clearRect(0,0,d,d);ctx.drawImage(a.scanImage?.()??v,left,top,d,d,0,0,d,d);
   return {data:ctx.getImageData(0,0,d,d).data,width:d,height:d,left,top,background,scale:small.k,smallWidth:small.node.width};
  };
  await swing(a,meta,r,read);
  guard(a,meta,r);
  const z=meta.proxy,obs={},fps=a.data.fps;
  if(!z||fps<18||fps>90||r<13)return;
  for(const at of [z.take,z.land])for(let f=Math.max(0,at-Math.ceil(.36*fps));f<=Math.min(a.n-1,at+Math.ceil(.36*fps));f++){
   const m=a.data.track[f];if(!m||m.h||obs[f])continue;
   const image=await read(f,m),q=shoeEdge(image,m,r);
   if(f<z.take)alignKnees(P(a,f),image,r);
   if(q)obs[f]=q;
   else if(at===z.take&&obs[f-1]&&obs[f-2]&&obs[f-3]&&Math.abs(obs[f-1].x-m.x)<r&&
     Math.abs(obs[f-1].x-obs[f-2].x)<.72*r&&f>=at-.17*fps){
    const edge=risingEdge(image,obs[f-1],r);
    if(edge)obs[f]=edge;
   }
  }
  const timing=contactWindow(obs,z,r,fps);
  if(timing)Object.assign(z,timing,{shoe:true});
 }
 return {contactWindow,guard,kit,distance,recover,armRegion,reach,vote,legs,polish};
})();
