// Synthetic crossing. No recordings or real landmarks are needed.
const fs=require('node:fs'),assert=require('node:assert/strict');
const P=(a,f)=>a.data.points[f]||{},M=a=>a.data.marks;
const hip=p=>p[8]&&p[9]?{x:(p[8].x+p[9].x)/2,y:(p[8].y+p[9].y)/2,h:p[8].h||p[9].h}:null;
const trusted=p=>p&&!p.h&&!p.filled,sec=(a,f)=>f/a.data.fps,frame=(a,t)=>Math.round(t*a.data.fps);
const spike=['도움닫기','발 디딤','도약','팔 당기기','타격','착지'].map(n=>[n]),jointReview=()=>({});
const Jump=eval(fs.readFileSync('jump.js','utf8')+';Jump');
function sample(mode='jump'){
 const meta={scale:20,bend:22},data={fps:30,auto:meta,points:{},marks:[],hand:7,zones:{}};
 const a={data,n:41},rows={};
 function pose(x,rise){
  const p={1:{x,y:200-rise}};
  for(const [j,dy,dx] of [[2,14,7],[4,7,15],[6,-5,10],[8,45,5],[10,72,8],[12,100,10],[14,106,10]]){
   for(let k=0;k<2;k++)p[j+k]={x:x+(2*k-1)*dx,y:200+dy-rise};
  }
  return p;
 }
 for(let f=0;f<a.n;f++){
  const y=mode==='static'?0:Math.max(0,1-((f-22)/7)**2)*30;
  const q=pose(200+Math.max(0,16-f)*4,y),other=pose(260,0);
  if(mode==='toe'&&y>0)for(let k of [12,13,14,15])q[k].y=k<14?288:305;
  rows[f]=[[{points:other},{points:q}],[{points:q}]];
  const hidden=f>=18&&f<=26;
  data.points[f]=mode==='other'?other:hidden?{}:{...q};
  if(hidden)data.zones[f]=true;
  if(mode!=='noBall'&&(f===22||f===23))data.points[f][0]={x:f===22?200:185,y:138};
  if(mode==='gap'&&hidden)rows[f]=[];
 }
 const original=JSON.stringify(data);
 const result=Jump.resolve(a,meta,20,rows);
 if(!result)assert.equal(JSON.stringify(data),original);
 return {result,a};
}
const {result,a}=sample();
assert(result);
assert(result.marks.every((v,i,m)=>v!=null&&(!i||v>m[i-1])));
assert.equal(result.marks[4],22);
assert.equal(P(a,22)[1].x,200);
assert.equal(P(a,22)[0].y,138);
assert(!P(a,22)[7]); // do not substitute a low wrist
const review=Jump.review(a,result.marks);
assert.equal(review.cues.length,6);
assert(review.rows[4].basis.includes('미확인'));
assert(review.cues[4][1].includes('0ms'));
for(const mode of ['static','other','noBall','gap','toe'])assert(!sample(mode).result,mode);
console.log('PASS · jump recovery, stage review, crossed players, stationary player, grounded toes, missing ball or pose');
