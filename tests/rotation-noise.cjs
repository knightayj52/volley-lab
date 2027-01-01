'use strict';
// Usage: node tests/rotation-noise.cjs [path-to-previous-release]
// Exercise only the downstream estimator, not the camera or pose model.
const fs=require('node:fs'),assert=require('node:assert/strict'),P=(a,f)=>a.data.points[f]||{};
function evaluate(path){
 const E=eval(fs.readFileSync(path+'/evidence.js','utf8')+';Evidence');
 const errors=[];
 let missed=0;
 for(const y of [-60,-30,-20,0,25,35,45,60])for(const h of [-10,0,15,25])for(const phase of [-178,-87,0,78,165]){
  if(Math.abs(y-h)>55)continue;
  const a={data:{hand:6,auto:{scale:20},points:{}}},frames=[0,2,5,8,11,14],axes={};
  // Hold each direction steady around both anchors. Inject the same
  // one-frame disturbance at each anchor with opposing signs.
  for(let j=3;j<=13;j++){
   axes[j]=[0,1,2].map(i=>{
    const q={};
    for(const k of [2,8]){
     let d=phase+(j<8?0:k===2?y:h)+[-4,0,4][i];
     if(j===5||j===11)d+=[0,8,38][i]*(j===5?-1:1);
     const r=d*Math.PI/180;
     q[k]={c:1,world:[.3*Math.cos(r),0,.3*Math.sin(r)]};q[k+1]={c:1,world:[0,0,0]};
    }
    return q;
   });
  }
  const out=E.assess(a,frames,axes).yaw;
  if(!out){missed++;continue}
  errors.push(Math.abs(out[0]-y),Math.abs(out[1]-h));
 }
 const mae=errors.reduce((a,b)=>a+b,0)/errors.length;
 console.log(path,{accepted:errors.length/2,missed,syntheticMAE:mae});
 return {mae,missed};
}
if(process.argv[2])evaluate(process.argv[2]);
const result=evaluate('.');
assert.equal(result.missed,0);
assert(result.mae<=5);
