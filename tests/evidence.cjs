// Independent crops are agreement checks, not independent cameras.
const fs=require('node:fs'),assert=require('node:assert/strict');
const P=(a,f)=>a.data.points[f]||{};
const E=eval(fs.readFileSync('evidence.js','utf8')+';Evidence');
const frames=[0,3,5,7,9,12],a={n:15,data:{points:{},auto:{scale:20},hand:6}};
const p=(x,y)=>({x,y,c:.9});
const pose={2:p(10,65),4:p(13,40),6:p(15,20),8:p(10,72),10:p(11,93),12:p(15,120)};
const raw={};for(let i=1;i<14;i++)raw[i]=[structuredClone(pose),structuredClone(pose)];
a.data.points[9]={0:p(15,17)};
const ok=E.assess(a,frames,raw);
assert.equal(ok.elbow[0],4);assert.equal(ok.knees.length,1);
assert(E.valid(ok,15));assert(!E.valid({...ok,yaw:[NaN,Infinity]},15));
raw[9][0][4].x+=21;raw[3][1][10].x+=16;
assert(!E.assess(a,frames,raw).elbow);assert.deepEqual(E.assess(a,frames,raw).knees,[]);
raw[9][0]=structuredClone(pose);a.data.points[9][0].h=true;
assert(!E.assess(a,frames,raw).elbow);
raw[9][1][4].c=.15;a.data.points[9]={0:p(15,17),2:pose[2],4:pose[4],6:{...pose[6],h:true,fit:true}};
assert(!E.assess(a,frames,raw).elbow);
const yaw=(t,i,d)=>{for(let f=t-1;f<=t+1;f++)for(const q of raw[f]){
 q[i]={...p(0,0),world:[.3*Math.cos(d*Math.PI/180),0,.3*Math.sin(d*Math.PI/180)]};
 q[i+1]={...p(1,1),world:[0,0,0]};
}};
yaw(5,2,175);yaw(9,2,-165);yaw(5,8,170);yaw(9,8,-180);
assert.deepEqual(E.assess(a,frames,raw).yaw,[20,10]);yaw(9,8,1);
assert(!E.assess(a,frames,raw).yaw);
console.log('PASS occlusion, false wrist, estimated ball, angle wrap, flipped pelvis and invalid imports');
