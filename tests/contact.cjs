'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const P=(a,f)=>a.data.points[f]||{},sec=(a,f)=>a.pts[f];
const C=eval(fs.readFileSync('contact.js','utf8')+';Contact');
const E=eval(fs.readFileSync('evidence.js','utf8')+';Evidence');
const point=(x,y)=>({x,y,c:1}),f=6,frames=[0,1,3,4,f,12],k=6;
const a={n:14,pts:Array.from({length:14},(_,i)=>i/30+(i%2)*.002),data:{auto:{scale:20,turn:true},hand:k,points:{}}};
const pose={2:point(55,89),4:point(55,69),6:point(55,49),14:point(53,45)};
const fixture=()=>{
 for(let j=0;j<a.n;j++){
  const t=sec(a,j)-sec(a,f+1);
  a.data.points[j]={0:t<0?point(50,40+t*300):point(50-t*300,40),1:point(40,75)};
 }
};
fixture();
const q=a.data.points[7][0];q.h=true;q.filled=true;
let raw={6:[pose],7:[pose,structuredClone(pose)]};
let z=C.inspect(a,frames,raw);
assert.equal(z.hit,7);assert(z.hand);assert.equal(z.other,6);
const proof=E.assess(a,[0,1,3,4,7,12],raw,z);
assert.equal(proof.elbow[1],180);assert(E.valid(proof,a.n));
assert(!E.valid({...proof,strike:{...z,band:[180,120]}},a.n));
assert(!E.valid({...proof,strike:{...z,other:12}},a.n));
raw[7][1][14].c=.1;
assert.equal(C.inspect(a,frames,raw).hit,6);
a.data.contact={f};assert(!C.inspect(a,frames,raw));delete a.data.contact;
a.data.points[f][1]=point(50,33);assert(!C.inspect(a,frames,raw));
fixture();
for(let j=0;j<a.n;j++)a.data.points[j][0]=point(50,40+sec(a,j)*300);
assert(!C.turn(a,f));
fixture();
for(let j=7;j<11;j++)a.data.points[j][0].h=true;
assert(!C.turn(a,f));
// A moving outline with a static background vs the same outline on a bystander.
const p=P(a,f);p[0]=point(55,40);p[1]=point(74,76);p[2]=pose[2];
p[4]={...pose[4],fit:true,h:true};p[6]={...pose[6],bounds:[170,180],fit:true,h:true};
P(a,f-1)[4]=p[4];P(a,f-1)[6]=p[6];raw[f]=[pose,pose];
const tiles={};
for(let i=3;i<=9;i++)tiles[i]={x:0,y:0,d:100,data:new Uint8Array(40000)};
for(let x=52;x<=58;x++)for(let y=49;y<=89;y++)tiles[f].data.set([180,125,104,255],4*(y*100+x));
assert.deepEqual(C.outline(a,f,raw,tiles),[170,180]);
raw[f]=[pose,{2:point(10,10)}];assert(!C.outline(a,f,raw,tiles));
raw[f]=[pose,pose];
for(const t of Object.values(tiles))t.data.set(tiles[f].data);
assert(!C.outline(a,f,raw,tiles));
// Known rotation at +/-180, conflicting central crop, absent neighbour.
const axes={};
for(let j=0;j<14;j++){
 const d=j<5?175:-155;
 const q={};for(const i of [2,8]){
  q[i]={...point(10,10),world:[.3*Math.cos(d*Math.PI/180),0,.3*Math.sin(d*Math.PI/180)]};
  q[i+1]={...point(20,10),world:[0,0,0]};
 }
 axes[j]=[q,q];
}
axes[3].pop();axes[2]=[];assert(!E.assess(a,frames,axes).yaw);
axes[5]=axes[4];assert.deepEqual(E.assess(a,frames,axes).yaw,[30,30]);
axes[3]=[];assert(!E.assess(a,frames,axes).yaw);
console.log('PASS variable frame times, contact correction, sparse flight, manual marks, stationary arm, alternate shoulder, rotation');
