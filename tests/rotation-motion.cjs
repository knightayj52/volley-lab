'use strict';
// Usage: node tests/rotation-noise.cjs [path-to-previous-release]
// Exercise only the downstream estimator, not the camera or pose model.
const fs=require('node:fs'),assert=require('node:assert/strict'),P=(a,f)=>a.data.points[f]||{};
function evaluate(path){
 const E=eval(fs.readFileSync(path+'/evidence.js','utf8')+';Evidence');
 const errors=[],cases=[];
 let missed=0,seed=381;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
 for(let rate of [-6,-3,0,3,6])for(const y of [-60,-30,-20,0,25,35,45,60])for(const h of [-10,0,15,25])for(const phase of [-178,-87,0,78,165]){
  if(Math.abs(y-h)>55)continue;
  const a={data:{hand:6,auto:{scale:20},points:{}}},frames=[0,2,5,8,11,14],axes={};
  // Simulate local rotation rates of -6 to +6 degrees/frame. Mix
  // jitter with occasional 42 degree outlier crops using a fixed seed.
  for(let j=3;j<=13;j++){
   axes[j]=[0,1,2].map(i=>{
    const q={};
    for(const k of [2,8]){
     let d=phase+(j<8?0:k===2?y:h)+rate*(j<8?j-5:j-11)+(rand()-.5)*16;
     if(rand()<.08)d+=rand()<.5?-42:42;
     const r=d*Math.PI/180;
     q[k]={c:1,world:[.3*Math.cos(r),0,.3*Math.sin(r)]};q[k+1]={c:1,world:[0,0,0]};
    }
    return q;
   });
  }
  const out=E.assess(a,frames,axes).yaw;
  if(!out){missed++;cases.push(null);continue}
  cases.push((Math.abs(out[0]-y)+Math.abs(out[1]-h))/2);
  errors.push(Math.abs(out[0]-y),Math.abs(out[1]-h));
 }
 const mae=errors.reduce((a,b)=>a+b,0)/errors.length;
 console.log(path,{accepted:errors.length/2,missed,syntheticMAE:mae});
 return {mae,missed,cases};
}
const result=evaluate('.');
assert(result.mae<=3&&result.missed<68);
if(process.argv[2]){
 const prev=evaluate(process.argv[2]);
 const same=result.cases.map((x,i)=>[x,prev.cases[i]]).filter(p=>p.every(Number.isFinite));
 const mae=i=>same.reduce((sum,r)=>sum+r[i],0)/same.length;
 console.log('Same accepted cases',same.length,'previous',mae(1),'current',mae(0));
}
