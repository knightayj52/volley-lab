// No private recordings required. Run with node tests/replay.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=n=>fs.readFileSync(path.resolve(__dirname,'..',n+'.js'),'utf8');
const P=(a,f)=>a.data.points[f]||{},hip=p=>p[8],trusted=p=>!!p&&!p.h;
const Replay=eval(src('replay')+'\nReplay');
const Rally=eval(src('ball-model')+'\n'+src('rally')+'\nRally');
const patches=[],heads=[],meta={jumps:1,balls:0};
const a={n:155,v:{videoHeight:480},data:{marks:[2,6,10,null,null,22],fps:30,auto:meta,points:{}}};
for(let f=0;f<a.n;f++){
 const head={x:230,y:270};
 a.data.points[f]={1:head};
 heads[f]=[{points:{1:head},radius:24}];
 const dt=f-111;
 const p={x:230+dt*(dt>0?-34:1),y:220+(dt>0?3*dt:14*dt+.4*dt*dt),r:8,prob:.9,contrast:.43};
 patches[f]=dt>=-16&&dt<=3?[p]:[];
}
const copy=x=>JSON.parse(JSON.stringify(x));
const hidden=patches.map(row=>row.map(p=>({points:{1:p},radius:24})));
assert.equal(Replay.descent(a,patches,hidden,24),undefined,'reject other faces');
const staticBall=patches.map(()=>[{x:230,y:220,r:7,prob:1,contrast:.7}]);
assert.equal(Replay.descent(a,staticBall,heads,24),undefined);
const truncated=copy(patches);truncated.length=112;
assert.equal(Replay.descent(a,truncated,heads,24).turn,false);
Replay.recover(a,meta,patches,heads,24);
assert.equal(meta.bend,111);assert(meta.balls>14);assert.equal(P(a,114)[0].x,128);
assert.deepEqual(a.data.marks,[],'no unrelated hop or invented contact');
assert.equal(Replay.focus(a).f,111);
Replay.pick(a,9);assert.equal(Replay.focus({...a}).f,9);assert.equal(Replay.focus(copy(a)).f,111);
Replay.pick(a,null);assert.equal(Replay.focus(a).f,111);
const stream=Rally.stream(32,32,1,20,30);
for(let f=24;f>=0;f--)stream.push(f,new Uint8Array(4096));
assert(Array.isArray(stream.frames[12]));
console.log('PASS · reverse scan, occlusion, truncated arc, fast exit, unrelated early hop, per-video replay override');
// Exercise the production edit list without invoking a browser encoder.
const Precision=eval(src('precision')+'\nPrecision');
const M=a=>a.data.marks,sec=(a,f)=>f/a.data.fps,frame=(a,t)=>Math.min(a.n-1,Math.floor(t*a.data.fps+.00001));
const isAttack=()=>true,clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const film=src('film'),plan=eval('('+film.slice(film.indexOf('function plan(a)'),film.indexOf('function paint(')).trim()+')');
a.v.duration=a.n/30;a.v.videoWidth=640;
const old=copy(a);
old.data.auto={frames:155};old.data.marks=[2,6,10,null,null,22];
for(const p of Object.values(old.data.points))delete p[0];
for(const record of [old,a]){
 const cut=plan(record),slow=cut.sequence.filter(q=>q.slow&&!q.hold);
 assert.equal(slow.length,a.n);
 assert.equal(slow.at(-1).f,a.n-1);
 assert(!cut.sequence.some(q=>q.f<30&&(q.hold||q.summary)));
}
assert.equal(plan(a).sequence.at(-1).f,111);
Replay.pick(old,128);
const cut=plan(old);
assert.equal(cut.sequence.at(-1).f,128);
assert(cut.sequence.some(q=>q.hold&&q.f===128));
assert.equal(old.data.marks[4],null);
old.v.duration=19;old.n=570;Replay.pick(old,530);
assert(plan(old).sequence.some(q=>q.slow&&q.f===530));
console.log('PASS · late scene, full slow replay, missing contact, manual focus, long clip and old records');
