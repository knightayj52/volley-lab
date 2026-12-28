// Node smoke test. The DOM, Google and pose responses are in-memory stand-ins.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const html=read('index.html');
const empty=()=>{};
const brush=new Proxy({}, {get:(o,k)=>o[k]||empty});
function element(){
 const css=new Set();
 return {innerHTML:'',hidden:false,open:false,textContent:'',value:'0',v:0,children:[],selectedOptions:[{textContent:'공'}],
 classList:{toggle(k,on){if(on)css.add(k);else css.delete(k)},contains:k=>css.has(k)},
 setAttribute:empty,getContext:()=>brush,add:empty,addEventListener:empty,showModal(){this.open=true},close(){this.open=false},pause:empty,appendChild:empty,replaceChildren:empty,append:empty}
}
const ids={};
for(const [,id] of html.matchAll(/\sid="([^"]+)"/g)){assert(!ids[id],id);ids[id]=element()}
ids.tabs.children=Array.from({length:4},element);
ids.rate.value='.25';
const document={getElementById(k){assert.ok(ids[k],'missing '+k);return ids[k]},createElement:element,querySelectorAll:()=>[],querySelector:()=>null,addEventListener:empty,head:element()};
const calls=[];let chosen,auth,record;
class Picker{
 setDeveloperKey(){return this}setAppId(){return this}setOAuthToken(){return this}setLocale(){return this}
 setOrigin(){return this}addView(){return this}setTitle(){return this}setCallback(cb){this.cb=cb;return this}
 build(){return this}setVisible(){this.cb({action:'picked',docs:[{id:'fixture'}]})}
}
const ctx=vm.createContext({document,assert,console,Blob,File,URL,Option:function(){},performance,confirm:()=>true,crypto:globalThis.crypto,navigator:{},
 location:{origin:'http://localhost:8080',protocol:'http:'},setTimeout:()=>1,clearTimeout:empty,cancelAnimationFrame:empty,
 google:{accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient(o){auth=o;return {requestAccessToken(){}}}}},
 picker:{PickerBuilder:Picker,DocsView:class{setIncludeFolders(){return this}setSelectFolderEnabled(){return this}setMimeTypes(){}},ViewId:{DOCS:1},Action:{PICKED:'picked',CANCEL:'cancel'}}},
 gapi:{load:(_,opts)=>opts.callback()},fetch:async(url,init)=>{
 calls.push([url,init]);
 const json=x=>new Response(JSON.stringify(x));
 if(url.includes('/userinfo'))return json({sub:'fake-subject',email:'example@example.invalid'});
 if(url.includes('spaces=drive'))return json({files:[]});
 if(url.includes('/upload/'))return json({id:'written',ownedByMe:true,shared:false});
 if(url.includes('fields=id'))return json({id:'new-folder',ownedByMe:true,shared:false});
 if(record&&url.includes('fields=name'))return json({name:'test.json',size:record.length,mimeType:'application/json'});
 if(record&&url.includes('alt=media'))return new Response(record);
 if(url.includes('fields=name'))return json({name:'test.mp4',size:'1',mimeType:'video/mp4'});
 if(url.includes('alt=media'))return new Response('x');
 throw Error(url)
 }});
ctx.window=ctx;
const run=s=>vm.runInContext(s,ctx);
for(const file of ['config.js','app.js','spike.js','motion.js','reports.js','chain.js','focus.js','studio.js','pose.js','device.js','vault.js','cloud.js'])run(read(file));
run(`
assert.equal(idx,2);assert.equal(ready(),false);
$('login').onclick();assert($('setup').open);$('dismiss').onclick();
s.file={name:'test.mp4',size:1};s.name=s.file.name;s.n=90;
Object.assign(s.v,{videoWidth:464,videoHeight:848,duration:3});
s.data.marks=[0,3,8,9,14,25];refresh();
assert.equal(span(s,2,5).toFixed(3),'0.567');
assert.equal(span(s,2,4).toFixed(3),'0.200');
assert.equal(span(s,4,5).toFixed(3),'0.367');
assert.equal(C.width,800);
assert.equal(angle({x:0,y:1},{x:0,y:0},{x:1,y:0}),'90°');
assert.equal(closest([{x:500,y:100,radius:30},{x:105,y:102,radius:25}],{x:100,y:100},true).x,105);
assert(!closest([{x:500,y:100,radius:30}],{x:0,y:0},true));
const points=candidates({landmarks:[Array.from({length:33},(_,i)=>({x:.3,y:i/33,visibility:i===15?.3:.9}))]},464,848)[0].points;
assert.equal(Object.keys(points).length,13);assert(points[6].h);s.data.points[8]=points;
const backup=JSON.stringify(snapshot());restoreRecord(JSON.parse(backup));
assert.equal(s.data.points[8][6].h,true);
const invalid=JSON.parse(backup);invalid.data.points[8][6].y=9999;assert.throws(()=>restoreRecord(invalid));
tab(0);assert($('tabs').children[1].classList.contains('on'));
s.n=90;s.data.ref=[{x:300,y:200},{x:300,y:120},{x:200,y:200}];s.data.marks=[0,3,6,10,36];s.data.points[6]={0:{x:400,y:180}};
let o=flight(s);assert.equal(o.T,1);
for(let f=6;f<=36;f++)s.data.points[f]={0:o.b.px(o.ideal(f))};
assert.equal(flight(s).score,'100.0%');s.data.points[8][0].x+=21;assert.equal(flight(s).score,'100.0%');
s.data.points[8][0].x++;assert.equal(flight(s).score,'96.8%');s.data.points[8][0].h=true;assert.equal(flight(s).score,undefined);
tab(2);
`);
run(`
{
 // Pure coordinate fixture. The ground is y=500, body marker y=300 at rest.
 const a=blank(2);
 a.n=60;
 const q=(x,y)=>({x,y});
 for(let f=0;f<60;f++){
  const up=f>=15&&f<33;
  const lift=up?30+60*(1-((f-24)/9)**2):0;
  const y=300-lift+(f===12?25:0);
  const wrist=q(220,125+(f-25)**2);
  a.data.points[f]={
   8:q(180,y),9:q(220,y),12:q(f===7?90:175,500-lift),13:q(225,500-lift),
   3:q(220,195),5:f===19?q(250,170):q(220,160),7:wrist
  };
 }
 a.data.points[26][0]=q(221,125);
 const draft=spikeReview.suggest(a);
 assert.deepEqual(draft.candidate,[7,12,15,19,26,33]);
 assert.equal(draft.count,1);
 a.data.points[26][0].h=true;assert.equal(spikeReview.suggest(a).candidate[4],25);
 a.data.points[26][0].h=false;
 const marks=[null,null,16,null,27,32];const merged=spikeReview.merge(marks,draft.candidate);
 assert.deepEqual(merged,[7,12,16,19,27,32]);
 assert.equal(spikeReview.merge([null,null,22],draft.candidate)[3],null);
 a.data.marks=draft.candidate;
 const m=spikeReview.metrics(a);
 assert.equal(m.peak,24);assert.equal(m.rise,'60 px');assert.equal(m.elbow,'180°');
 assert.equal(m.speed,'50 px/s');assert(Math.abs(m.delay-2/30)<1e-6);
 a.data.confirmed=true;a.data.ref=[q(0,500),q(0,340),q(200,500)];
 assert.equal(spikeReview.metrics(a).rise,'30 cm');
 assert.equal(spikeReview.metrics(a).speed,'0.25 m/s');
 a.data.points[25][7].h=true;
 assert.equal(spikeReview.metrics(a).speed,undefined);
 a.data.points[24][9].h=true;
 assert.equal(spikeReview.metrics(a).peak,undefined);
 assert.equal(spikeReview.suggest(a),null);
 a.data.points[24][9].h=false;
 a.data.points[25][7].h=false;
 a.data.hand=6;
 assert.equal(spikeReview.suggest(a).candidate[4],null);
 assert.equal(spikeReview.metrics(a).speed,undefined);
 a.data.hand=7;
 a.pts=Array.from({length:60},(_,i)=>i/30+(i>24?.005:0));
 assert(Math.abs(spikeReview.metrics(a).delay-2/30-.005)<1e-6);
 a.pts=null;
 const original=s;
 a.data.marks=[];a.v.videoWidth=600;a.v.videoHeight=560;
 a.v.duration=2;
 s=clips[2]=a;
 refresh();
 $('suggest').onclick();
 assert.deepEqual(s.data.marks,[]);
 $('accept').onclick();
 assert.deepEqual(s.data.marks,draft.candidate);
 $('peak').onclick();assert.equal(s.f,24);
 $('undo').onclick();assert.deepEqual(s.data.marks,[]);
 seek(5);loopPoint(true);seek(4);loopPoint(false);
 assert(!s.loop.enabled);
 seek(11);loopPoint(false);
 assert(s.loop.enabled);
 s.v.currentTime=11/30;assert(!loopReached(s));
 s.v.currentTime=12/30;assert(loopReached(s));
 $('repeat').onclick();assert(!s.loop.enabled);
 assert.equal(chartSeek(89),0);assert.equal(chartSeek(959),59);
 for(const p of Object.values(a.data.points)){p[12].y=500;p[13].y=500}
 assert.equal(spikeReview.suggest(a),null);
 s=clips[2]=original;
 tab(0);$('nextGap').onclick();assert.equal(s.f,8);
 delete s.data.points[6];refresh();$('nextGap').onclick();assert.equal(s.f,6);
 tab(2);
 assert(!JSON.stringify(snapshot()).includes('loop'));
}
`);
console.log('PASS: six candidates, manual priority, evidence gaps, jump/arm units, variable time, loop boundaries, graph and toss gaps');

run(`
{
 const old=s, oldB=clips[4],q=(x,y)=>({x,y});
 const a=blank(2);a.n=120;a.file={name:'sample',size:100};a.name='sample';
 Object.assign(a.v,{videoWidth:800,videoHeight:600,duration:2});
 a.data.fps=60;a.data.hand=7;a.data.marks=[2,10,20,25,30,46];
 a.data.ref=[q(0,300),q(0,220),q(100,300)];
 a.data.points[30]={0:q(200,230),3:q(180,285),5:q(190,255),7:q(200,225),9:q(150,370)};
 a.data.points[25]={3:q(170,285),5:q(190,260),7:q(177,230)};
 for(let i=1;i<=7;i++)a.data.points[30+i]={0:q(200+20*i,230+15*i)};
 for(let i=21;i<30;i++)(a.data.points[i]??={})[0]=q(150+i,200+(25-i)**2);
 assert.equal(approachTiming(a).ms,-83);
 a.data.points[28][0].h=true;assert(!approachTiming(a));
 a.data.points[28][0].h=false;
 const raw=strike(a);
 assert.equal(raw.speed,'1500 px/s');assert.equal(raw.kph,undefined);
 assert.equal(raw.angle,'하향 36.9°');
 a.data.confirmed=true;
 assert.equal(strike(a).speed,'54.0 km/h');assert.equal(strike(a).net,70);
 assert.equal(strike(a).wristGap,5);
 a.data.points[32][0].h=true;assert.equal(strike(a).speed,undefined);
 delete a.data.points[32][0].h;
 a.data.points[32][0].quality=17;assert.equal(strike(a).speed,undefined);
 delete a.data.points[32][0].quality;
 a.data.points[32][0].y+=200;assert.equal(strike(a).speed,undefined);
 a.data.points[32][0].y-=200;
 a.data.ref[1]=q(211,300);assert.equal(strike(a).kph,undefined);
 a.data.ref[1]=q(0,220);
 a.pts=Array.from({length:120},(_,i)=>i/60+(i%2)*.003);
 for(let i=1;i<=7;i++){
  const dt=sec(a,30+i)-sec(a,30);a.data.points[30+i][0]=q(200-1200*dt,230-900*dt);
 }
 assert.equal(strike(a).angle,'상향 36.9°');assert.equal(strike(a).speed,'54.0 km/h');
 a.pts=null;
 s=clips[2]=a;refresh();
 seek(30);$('setContact').onclick();assert(contactMode());setContact(q(198,235));
 assert(contactReadout(a)[0].includes('왼쪽 2 px'));assert.equal(contactReadout(a).length,3);
 setSpin('start');seek(42);setSpin('end');$('turns').value=2;$('turns').onchange();
 assert(Math.abs(spinResult(a)-600)<1e-6);
 s.data.spin.turns=4;assert.equal(spinResult(a),undefined);
 s.data.spin.turns=2;
 const record=JSON.parse(JSON.stringify(snapshot()));restoreRecord(record);
 assert(!s.data.confirmed);assert.equal(s.data.spin.turns,2);assert.equal(s.data.contact.x,198);
 record.data.contact.f=39;assert.throws(()=>restoreRecord(record));
 record.data.contact.f=30;record.data.spin.turns=-1;assert.throws(()=>restoreRecord(record));
 record.data.spin.turns=1;record.data.points[32][0].quality=123;assert.throws(()=>restoreRecord(record));
 seek(31);mark(4);assert(!s.data.contact);assert(!s.data.spin);$('undo').onclick();
 delete a.data.points[32][0];seek(32);fillGap();assert(P(a,32)[0].filled);assert(!trusted(P(a,32)[0]));
 assert(!strike(a).speed);assert(ballIssues(a).includes(32));$('undo').onclick();assert(!P(a,32)[0]);
 const pix=new Uint8Array(40*40*4);assert.equal(patchQuality(pix,pix,20,20,20,20,5,40),0);
 for(let j=0;j<40*40;j++)pix[j*4]=j%255;
 assert(patchQuality(pix,pix,20,20,20,20,5,40)>65);
 const b=blank(4);b.n=120;Object.assign(b.v,{videoWidth:800,videoHeight:600,duration:4});
 b.data.marks=[2,5,9,12,18,25];clips[4]=b;tab(5);
 assert(ready());seek(0);assert.equal(a.f,20);assert.equal(b.f,9);
 seek(500);assert.equal(a.f,30);assert.equal(b.f,18);
 step(1);assert.equal(a.f,31);seek(1000);assert.equal(a.f,46);assert.equal(b.f,25);
 tab(2);s=clips[2]=old;clips[4]=oldB;refresh();
}
`);
console.log('PASS: flight vector and calibration, manual contact/RPM, invalid imports, ball confidence, interpolation and dual spike synchronization');

run(read('tests/advanced.js'));
console.log('PASS: rotation wrap and velocity order, VFR, toss timing, footwork, profiles, hand contact, spin, new records and rejection paths');
(async()=>{
 ids.clientId.value='123456-fake.apps.googleusercontent.com';
 ids.apiKey.value='AIza'+'X'.repeat(35);ids.projectNumber.value='123456';
 ids.configForm.onsubmit({preventDefault:empty});await ids.login.onclick();
 assert(auth.scope.includes('/auth/drive.file'));assert(!auth.scope.includes('drive.readonly'));
 await auth.callback({access_token:'test-only',expires_in:3600});
 assert.equal(ids.login.hidden,true);
 await ids.cloudSave.onclick();
 const sent=calls.find(([url])=>url.includes('/upload/'))[1].body;
 assert(sent.includes('application/json'));assert(!sent.includes('test-only'));assert(!sent.includes('video/mp4'));
 for(const k of ['clientId','apiKey','projectNumber','test-only','example@example.invalid'])assert(!sent.includes(k));
 record=sent.split('Content-Type: application/json; charset=UTF-8\r\n\r\n').at(-1).split('\r\n--')[0];
 assert.equal(JSON.parse(record).data.marks[4],14);
 assert.equal(calls.length,8);
 run('s.data.marks[4]=15');
 await ids.cloudLoad.onclick();
 assert.equal(run('s.data.marks[4]'),14);
 record=null;
 run('openVideo=async file=>{window.opened=file.name}');
 await ids.drive.onclick();assert.equal(ctx.opened,'test.mp4');
 ids.logout.onclick();assert.equal(ids.login.hidden,false);assert(!run('ready()'));
 if(process.argv[2]){
 const file=new Blob([fs.readFileSync(process.argv[2])]);
 const times=await run('timings')(file,5.133333333);
 assert.equal(times.length,153);assert(Math.abs(times[62]-62/30)<.001);
 console.log('Video timing check passed');
 }
 console.log('PASS: UI state, phase timing, pose mapping, distance threshold, restore validation, simulated OAuth / Picker / Drive save, restore and logout');
})().catch(err=>{console.error(err);process.exitCode=1});
