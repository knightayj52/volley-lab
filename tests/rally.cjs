// No video or Google account required. Run with node tests/rally.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=name=>fs.readFileSync(path.resolve(__dirname,'..',name+'.js'),'utf8');
const trusted=q=>!!q&&!q.h&&!q.filled;
const hip=p=>p[8]&&p[9]&&{x:(p[8].x+p[9].x)/2,y:(p[8].y+p[9].y)/2,h:p[8].h||p[9].h};
const P=(a,f)=>a.data.points[f]||{};
const Rally=eval(src('ball-model')+'\n'+src('rally')+'\nRally');
const Auto=eval(src('auto-motion')+'\nAutoMotion');
const a={n:110,data:{fps:30,points:{}}},found=new Map(),r=24;
const patches=[];
for(let f=0;f<a.n;f++){
 const d=Math.max(0,1-Math.pow((f-55)/13,2))*29;
 const points={1:{x:193,y:198-d},6:{x:175,y:202-2*d},8:{x:188,y:250-d},9:{x:199,y:250-d},12:{x:192,y:302-d},13:{x:190,y:300-d,h:true}};
 found.set(f,{x:193,y:225-d,points,radius:r});
 a.data.points[f]=points;
 patches[f]=[{...points[1],r:7,contrast:.83,prob:.99}];
}
assert.equal(Rally.flight(a,found,patches,r),undefined,'head following the jump');
const jump=Rally.lift(a,found,r);
assert(jump&&jump.take<55&&jump.land>55);
const noBall={balls:0};
Rally.rescue(a,found,noBall,patches,r,true);
assert.equal(a.data.marks[4],null);assert.equal(noBall.lift,true);
for(let f=30;f<81;f++){
 const t=f-55;
 patches[f].push({x:185+(t<0?t:-5*t),y:145+(t<0?4*t:0),r:7,contrast:.63,prob:.9});
}
const z=Rally.flight(a,found,patches,r);
assert(z&&Math.abs(z.impact-55)<=1);
assert(!z.segment.some(q=>q.x===193&&q.y>155),'exclude the face');
assert.equal(Rally.flight(a,found,patches.map(list=>list.map(p=>({...p,prob:0}))),r),undefined);
const meta={balls:0};
Rally.rescue(a,found,meta,patches,r,true);
assert(meta.turn&&meta.balls>25&&a.data.marks[4]===z.impact);
const p=P(a,100);p[2]={x:190,y:220};p[3]={x:196,y:220};
Rally.protect(a,meta,{100:{x:247,y:225}},r);
assert.equal(P(a,100)[1],undefined);assert.equal(a.data.zones[100].x,247);
const fixed=Array.from({length:12},(_,i)=>[{x:193+i,y:194,r:7,score:.97}]);
fixed.patches=fixed.map(l=>l.map(q=>({...q,prob:.96})));
assert.equal(Auto.track(a,fixed,found),0);
console.log('PASS · face rejection, truncated flight, separate lift, ambiguous pose and late identity change');
