'use strict';
const TossScan=(()=>{
 // A net band must meet a vertical red/white striped antenna. Never assume
 // the antenna position from a plain post or use guessed scale for an official score.
 function antenna(samples,w,h,k){
  if(samples.length<3)return;
  const color=(x,y)=>{
   let red=0,white=0;
   for(const rgb of samples){
    const j=(y*w+x)*4,r=rgb[j],g=rgb[j+1],b=rgb[j+2];
    if(r>110&&r>g*1.38&&r>b*1.3)red++;
    if(Math.min(r,g,b)>145&&Math.max(r,g,b)-Math.min(r,g,b)<50)white++;
   }
   return red>samples.length/2?1:white>samples.length/2?2:0;
  };
  let best;
  for(let x=2;x<w-2;x+=1){
   let runs=[],last;
   for(let y=0;y<h*.8;y++){
    const c=color(x,y);
    if(!c){if(last&&y-last.end>2){last=null;runs=[]}continue}
    if(last?.c===c){last.end=y;continue}
    last={start:y,end:y,c};runs.push(last);if(runs.length>9)runs.shift();
    if(runs.length<7)continue;
    const lengths=runs.slice(-7,-1).map(q=>q.end-q.start+1);
    const unit=lengths.reduce((s,n)=>s+n,0)/6;
    if(unit<2||lengths.some(n=>Math.abs(n-unit)>unit*.46))continue;
    const span=Math.round(unit*10);
    for(const dir of [-1,1])for(let yy=y;yy<Math.min(h,y+unit*4);yy++){
     if(yy<unit*8||x+span*dir<0||x+span*dir>=w)continue;
     for(const slope of [-.12,-.06,0,.06,.12]){
      let n=0;
      for(let j=1;j<=span;j++){
       const z=yy+Math.round(j*slope),u=x+j*dir;
       if(color(u,z)===2&&color(u,z-4)!==2)n++;
      }
      if(n/span>.72&&(!best||best.score<n/span))best={score:n/span,ref:[[x,yy],[x,yy-unit*8],[x+span*dir,yy+span*slope]].map(([u,v])=>({x:u/k,y:v/k}))};
     }
    }
   }
  }
  return best?.ref;
 }
 function start(a,balls,top){
  const at=f=>P(a,f)[0];
  let f=top;
  while(f>0&&sec(a,top)-sec(a,f)<1.6){
   const b=at(f),q=at(f+1);
   if(!b)break;
   const seq=[1,2,3,4].map(i=>at(f+i)).filter(Boolean);
   const trend=key=>seq.length?seq.map((p,i)=>(p[key]-b[key])/(i+1)).sort((a,b)=>a-b)[Math.floor(seq.length/2)]:0;
   const vx=trend('x'),vy=trend('y');
   const spots=balls[f-1].filter(z=>z.score>=.65&&Math.abs(z.x-b.x+vx)<z.r*2.2&&z.y>b.y-z.r*.22&&Math.abs(z.y-b.y+vy)<z.r*2.4);
   const p=at(f-1)??spots.sort((l,r)=>Math.hypot(l.x-b.x+vx,l.y-b.y+vy)-Math.hypot(r.x-b.x+vx,r.y-b.y+vy))[0];
   if(!p||p.y<b.y-2)break;
   if(!at(f-1))(a.data.points[f-1]??={})[0]={x:p.x,y:p.y,a:true,quality:Math.round(p.score*100)};
   f--;
  }
  if(top-f<5||!at(f)||!at(f+2)||at(f+2).y>=at(f).y)return;
  return f;
 }
 function handoff(a,first,poses){
  if(first==null)return;
  for(let f=first;f<=first+3;f++){
   const b=P(a,f)[0],next=P(a,f+1)[0];if(!b||!next||next.y>=b.y)continue;
   for(const p of poses[f]||[]){
    const face=p.points[1],arms=[p.points[6],p.points[7]];
    if(face&&b.y<face.y&&arms.every(v=>trusted(v)&&Math.hypot(v.x-b.x,v.y-b.y)<p.radius*.96))return f+1;
   }
  }
 }
 function analyze(a,frames,balls,at,chosen){
  const found=AutoMotion.follow(frames,at,chosen),meta={frames:found.size,balls:0};
  for(const [f,q] of found)a.data.points[f]=q.points;
  const flight=AutoMotion.arc(a,balls,found,true);
  if(!flight)return meta;
  for(const b of flight.segment)(a.data.points[b.f]??={})[0]={x:b.x,y:b.y,quality:Math.round(b.score*100),a:true};
  const first=start(a,balls,flight.top.f);
  if(first!=null)for(const f of Object.keys(a.data.points))if(+f<first)delete a.data.points[f][0];
  const release=handoff(a,first,frames.map((_,f)=>found.has(f)?[found.get(f)]:[]));
  meta.balls=Object.values(a.data.points).filter(p=>p[0]).length;
  if(release==null)return meta;
  const body=Array.from(found,([f,q])=>({f,p:q.points,h:hip(q.points)})).filter(q=>trusted(q.h)).sort((l,r)=>l.f-r.f);
  const before=body.filter(q=>q.f<release&&sec(a,release)-sec(a,q.f)<.55);
  const load=before.sort((l,r)=>r.h.y-l.h.y)[0];
  const step=load&&body.filter(q=>q.f<load.f&&sec(a,load.f)-sec(a,q.f)<.6&&trusted(q.p[12])&&trusted(q.p[13])).sort((l,r)=>Math.abs(r.p[12].x-r.p[13].x)-Math.abs(l.p[12].x-l.p[13].x))[0];
  const lowered=q=>q.f>release&&q.f<(flight.impact??a.n)&&[6,7].some(k=>trusted(q.p[k])&&trusted(q.p[k-4])&&q.p[k].y>q.p[k-4].y);
  const after=body.find((q,i)=>lowered(q)&&body[i+1]?.f===q.f+1&&lowered(body[i+1]));
  a.data.marks=[step?.f??null,load?.f??null,release,after?.f??null,flight.impact??null];
  return meta;
 }
 return {analyze,start,handoff,antenna};
})();
