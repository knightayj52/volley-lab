// No private videos. Exercise false detections and a real path crossing a face.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const P=(a,f)=>a.data.points[f]||{};
const Replay=eval(fs.readFileSync(path.resolve(__dirname,'../replay.js'),'utf8')+'\nReplay');
const p=(x,y)=>({x,y,a:true,contrast:.8,gold:.6});
function fixture(){
 const a={n:60,v:{videoWidth:360},data:{fps:15,marks:[1,6,9,10,12,16],points:{}}};
 for(let i=0;i<60;i++)a.data.points[i]={1:p(150,190)};
 Object.assign(P(a,10),{0:p(150,105)});P(a,11)[0]=p(150,130);
 P(a,12)[0]=p(150,185);P(a,13)[0]=p(152,188);P(a,45)[0]=p(20,25);
 return [a,{balls:5,near:true,turn:true,bend:12,jump:{peak:11}},[],[],30];
}
{
 const v=fixture(),[a,m,patches]=v;patches[12]=[p(100,154)];
 Replay.audit(...v);
 assert.equal(a.data.marks[4],null);assert.equal(m.balls,3);assert(!m.near&&!m.turn);
 assert.equal(m.bodyPeak,11);assert.equal(P(a,13)[0],undefined);
}
{
 const v=fixture(),[a,m,patches]=v;patches[12]=[p(100,154)];patches[13]=[p(20,174)];
 Replay.audit(...v);
 assert.equal(a.data.marks[4],12);assert.equal(P(a,12)[0].x,100);
 assert(P(a,13)[0].h);assert(P(a,45)[0]);assert.equal(m.balls,5);
}
{
 const v=fixture(),[a,m,patches,frames]=v;
 frames[11]=[{points:{1:p(150,130)}}];m.pinned=true;Replay.audit(...v);
 assert.equal(m.balls,5);m.pinned=false;P(a,13)[0].a=false;Replay.audit(...v);
 assert(!P(a,11)[0]);assert(P(a,13)[0]);assert(!P(a,12)[0]);
}
{
 const v=fixture(),[a]=v;
 for(let i=-4;i<=4;i++)P(a,12+i)[0]=p(150+18*i,190+i*i*.5);
 Replay.audit(...v);assert.equal(a.data.marks[4],12);assert(P(a,12)[0]);
}
console.log('PASS head rejection, sparse exit, unrelated rallies, corrections and crossings');
