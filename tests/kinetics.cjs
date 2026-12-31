// Reproducible without footage, credentials or network access.
const assert=require('node:assert/strict'),fs=require('node:fs');
const P=(a,f)=>a.data.points[f]||{},trusted=p=>!!p&&!p.h&&!p.filled;
const sec=(a,f)=>a.pts[f],frame=(a,t)=>a.pts.reduce((i,x,j)=>Math.abs(x-t)<Math.abs(a.pts[i]-t)?j:i,0);
const K=eval(fs.readFileSync('kinetics.js','utf8')+';Kinetics');
function clip(fps,kind){
 const a={data:{fps,marks:[],hand:7,points:{},auto:{scale:20}},n:2*fps,pts:[]};
 for(let f=0;f<a.n;f++){
  const t=(f+(f%2)*.08)/fps;
  a.pts.push(t);
  const x=200+Math.min(.7,t)*90;
  const y=200-(kind==='still'?0:Math.max(0,1-((t-1)/.24)**2)*31);
  const p=a.data.points[f]={1:{x,y}};
  for(let j=0;j<2;j++)for(const [k,d] of [[2,14],[4,6],[6,-10],[8,45],[10,72],[12,100]]){
   const h=k===6&&kind==='hidden';
   p[k+j]={x:x+(2*j-1)*9,y:k===12&&kind==='planted'?300:y+d,h};
  }
 }
 K.finish(a,a.data.auto);
 return a;
}
for(const rate of [15,24,30,60]){
 const a=clip(rate),frames=a.data.marks;
 assert(frames[2]<rate&&rate<frames[5]);
 assert.equal(frames[4],null);
 const view=()=>K.review(a,{frames,joints:{elbow:'150°'}});
 const v=view();
 assert.equal(v.cues.length,6);assert.equal(v.rows.length,6);
 assert.equal(v.hasHit,false);assert.equal(v.frames[4],null);
 assert.equal(v.intervals.length,1);assert.equal(v.joints.elbow,undefined);
 assert.equal(v.hitTitle,'손 최고점');
 assert(!/px|NaN|undefined/.test(JSON.stringify(v)));
 assert.deepEqual(v,view());
 const hidden=K.review(clip(rate,'hidden'),{frames});
 assert.equal(hidden.hitTitle,'공중 구간');
 for(const kind of ['still','planted'])assert.deepEqual(clip(rate,kind).data.marks,[]);
 a.pts=a.pts.map(t=>t*4);
 assert.equal(view().intervals[0][0],'영상 구간');
 a.pts=a.pts.map(t=>t/4);frames[4]=rate;a.data.auto.turn=true;
 assert.equal(view().intervals.length,3);assert.equal(view().hasHit,true);
}
// A long ascent cannot use the nominal (normal speed) comparison window.
const long=clip(30);
long.data.marks=[];long.data.auto={scale:20};long.pts=long.pts.map(t=>t*3);
K.finish(long,long.data.auto);
assert(long.data.marks[2]<30&&long.data.marks[5]>30);
assert.equal(K.review(long,{frames:long.data.marks}).intervals[0][0],'영상 구간');
console.log('PASS · 15/24/30/60, uneven frame times, pose-only, hidden wrists, no jump, planted feet, slow motion and candidate contact');
