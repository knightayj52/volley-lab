// Executed inside the isolated application VM from check.cjs
{
 const old=s,priorToss=clips[0],a=s=clips[2]=blank(2),q=(x,y)=>({x,y});
 a.n=70;a.data.fps=50;a.file={size:123};a.name='synthetic';
 Object.assign(a.v,{videoWidth:800,videoHeight:600,duration:1.4});
 a.data.marks=[0,15,19,20,40,51];
 a.data.release=10;
 const sigmoid=(f,center,range)=>range/(1+Math.exp((center-f)/1.3));
 for(let f=0;f<55;f++){
  const p=a.data.points[f]={};
  for(const [k,t] of [[8,22],[2,26]]){
   const d=(165+sigmoid(f,t,50))*Math.PI/180;
   p[k]={x:220,y:300+k*10,world:[0,0,0]};
   p[k+1]={x:300,y:300+k*10,world:[.3*Math.cos(d),0,.3*Math.sin(d)]};
  }
  const r=(90+sigmoid(f,30,75))*Math.PI/180;
  p[5]=q(300,270);p[7]=q(300+(50+sigmoid(f,36,80))*Math.sin(r),270+(50+sigmoid(f,36,80))*Math.cos(r));
  p[12]=q((f===5||f===17?f-1:f)*5,f===3||f===15?450:500);p[13]=q((f===11?f-1:f)*6,f===9?450:500);
  if(f>=10&&f<40)p[0]=q(150+f,70+(f-23)**2);
 }
 const c=Lab.chain(a);
 assert(c.depth);assert.equal(c.hRange,50);assert.equal(c.bRange,50);assert.equal(c.turn,80);assert.equal(c.link,80);
 assert.equal(c.arm,120);assert(c.max>=30&&c.max<=50);
 assert.equal(c.peaks.map(p=>p.f).join(','),'22,26,30,36');
 assert.equal(Lab.timing(a).jump,180);assert.equal(Lab.timing(a).run,-200);
 assert.equal(Lab.timing(a).relative,-80);assert.equal(Lab.timing(a).percent,30);
 a.pts=Array.from({length:70},(_,i)=>i*.02+(i>=25?.005:0));
 assert.equal(Lab.timing(a).flight,605);
 assert.equal(Lab.chain(a).turn,85);
 a.pts=null;a.data.points[26][3].h=true;
 assert.equal(Lab.chain(a).turn,null);assert.equal(Lab.chain(a).max,undefined);
 a.data.points[26][3].h=false;
 a.data.apex=41;assert(Lab.timing(a).invalid);delete a.data.apex;
 a.data.steps=Lab.feet(a);assert.equal(a.data.steps.map(q=>q.f).join(','),'4,10,16');
 assert.equal(Lab.steps(a)[1].px,20);
 assert.equal(Lab.steps(a)[0].ms,120);
 a.data.points[10][13].h=true;assert(!Lab.steps(a));a.data.points[10][13].h=false;
 const report=singleReport(a);assert.equal(report.values.turn,80);assert.equal(report.values.relative,-80);
 assert.equal(report.values.arm,120);assert(report.tips.some(t=>t.includes('암스윙 연습')));
 assert(patterns([report,report]).length===0);assert(patterns([report,report,report]).length>=3);
 const backup=JSON.parse(JSON.stringify(a.data));
 for(const p of Object.values(a.data.points))for(const k of [2,3,8,9])delete p[k].world;
 assert(!Lab.chain(a).depth);assert.equal(singleReport(a).values.turn,undefined);
 a.data=backup;
 const hand=Array.from({length:21},()=>q(.5,.5)),box={x:0,y:0,size:100};
 assert.equal(Focus.choose([hand],box,q(49,50),50).length,21);
 assert(!Focus.choose([hand,hand],box,q(49,50),50));assert(!Focus.choose([hand],box,q(0,0),50));
 for(let f=19;f<44;f++){
  const p=a.data.points[f];
  p[5]=q(300,150);p[7]=q(300,100);p[0]=q(f<40?300:300+(f-40)*40,100+Math.abs(40-f)*5);
 }
 a.data.hands={40:hand.map(()=>q(300,100))};a.data.radius=20;
 assert.equal(Focus.contact(a).f,40);assert.equal(Focus.contact(a).source,'손 관절');
 a.data.points[40][0].h=true;assert(!Focus.contact(a));a.data.points[40][0].h=false;
 const rec=JSON.parse(JSON.stringify(snapshot()));
 restoreRecord(rec);assert.equal(a.data.hands[40].length,21);
 assert.equal(a.data.points[22][9].world.length,3);assert.equal(a.data.radius,20);assert.equal(a.data.release,10);
 for(const bad of [{release:-1},{apex:1234},{steps:[{k:9,f:3}]},{radius:0},{hands:{40:[q(1,2)]}},{points:{1:{2:{x:1,y:2,world:[1,2,null]}}}}]){
  assert.throws(()=>restoreRecord({...rec,data:{...rec.data,...bad}}));
 }
 const b=clips[0]=blank(0);
 b.n=a.n;b.name=a.name;b.data.marks=[0,2,3,5,40];b.data.fps=50;b.file={size:125};
 Object.assign(b.v,{videoWidth:800,videoHeight:600,duration:1.4});
 b.data.points[4]={0:q(5,10)};b.data.points[40]={0:q(5,10)};
 $('linkSet').onclick();assert.equal(a.data.release,10);
 b.file=a.file;$('linkSet').onclick();assert.equal(a.data.release,3);
 assert.equal(a.data.points[4][0].x,5);assert.equal(a.data.points[40][0].x,300);
 $('undo').onclick();assert.equal(a.data.release,10);
 const color=(k,symmetric=false)=>{
  const pixels=new Uint8ClampedArray(96*96*4);
  for(let i=0;i<96*96;i++){
   const r=Math.atan2(Math.floor(i/96)-47.5,i%96-47.5)-k*Math.PI/36;
   pixels[4*i]=Math.cos(4*r)>.4?245:50;
   pixels[4*i+1]=Math.sin((symmetric?2:3)*r)>.2?245:50;
   pixels[4*i+2]=Math.sin(6*r)>.1?220:10;
  }
  return Focus.signature(pixels,96);
 };
 const seq=dir=>Array.from({length:5},(_,i)=>({t:i/60,data:color(i*dir)}));
 assert.equal(Focus.spin(seq(3)),150);assert.equal(Focus.spin(seq(-3)),-150);
 assert(!Focus.spin(seq(0)));assert(!Focus.spin(seq(3).slice(0,3)));
 assert(!Focus.shift(color(0,true),color(3,true)));assert(!Focus.signature(new Uint8Array(96*96*4),96));
 const lm=Array.from({length:33},()=>({x:.3,y:.4,z:.5}));
 assert.equal(candidates({landmarks:[lm],worldLandmarks:[lm]},800,600)[0].points[9].world[2],.5);
 clips[0]=priorToss;s=clips[2]=old;refresh();
}
