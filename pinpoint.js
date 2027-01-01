'use strict';
// Temporary correction mode. Never replace an analysis until the new path
// has enough motion evidence. Neither crops nor video frames are persisted.
window.ballCorrection=(()=>{
 const bar=$('ballFix'),pin=$('pinBall'),note=$('pinNote'),back=$('undoPin');
 let active=null,undo,prior;
 function render(){
  bar.hidden=!quickAnalyze.simple()||!s.n||!isAttack(idx)||!s.data.auto;
  if(bar.hidden||active!==s.data){active=null;C.classList.remove('pinning')}
  pin.textContent=active?'선택 취소':'공 다시 지정';
  pin.setAttribute('aria-pressed',String(!!active));
  back.hidden=undo!==s.data;
  note.textContent=active?'공이 잘 보이는 장면에서 공 중심을 한 번 누르세요.':s.data.auto?.pinned?'직접 선택한 공을 기준으로 다시 추적했어요.':'공이 잘못 표시되면 원하는 장면에서 다시 지정하세요.';
 }
 pin.onclick=()=>{
  if(busy||bar.hidden)return;
  stop();active=active?null:s.data;
  C.classList.toggle('pinning',!!active);
  render();draw();
  if(active)$('stage').scrollIntoView({block:'center'});
 };
 back.onclick=()=>{
  if(busy||undo!==s.data)return;
  stop();checkpoint();s.data=prior;prior=undo=active=null;refresh();say('이전 공 경로를 복원했어요.');
 };
 async function run(q){
  if(busy||active!==s.data||s.v.seeking||playing)return;
  const a=s,f=a.f,old=a.data,v=a.v,handler=v.onseeked,dialog=$('pinDialog');
  const h=v.videoHeight,w=v.videoWidth,k=Math.min(1,640/Math.max(w,h));
  const radii=Object.values(old.points).map(p=>p[2]&&p[8]?Math.hypot(p[2].x-p[8].x,p[2].y-p[8].y)*.54:0).filter(x=>x>8).sort((x,y)=>x-y);
  const r=old.auto.scale||radii[radii.length>>1]||h*.055;
  const tile=document.createElement('canvas'),W=tile.width=Math.floor(w*k),H=tile.height=Math.floor(h*k);
  const c=tile.getContext('2d',{willReadFrequently:true});
  const stream=Rally.stream(W,H,k,r,old.fps);
  const lo=Math.max(0,f-Math.ceil(old.fps*3.4)),hi=Math.min(a.n-1,f+Math.ceil(old.fps*3.4));
  let cancel=false,msg;
  busy=true;active=null;v.onseeked=null;
  dialog.oncancel=e=>{e.preventDefault();cancel=true};
  $('stopPin').onclick=()=>{cancel=true};
  $('pinProgress').value=0;dialog.showModal();
  try{
   for(let i=lo;i<=hi;i++){
    if(cancel||a!==s||old!==a.data)return;
    await moveTo(a,i);
    await new Promise(resolve=>{const id=requestAnimationFrame(()=>{clearTimeout(t);resolve()});const t=setTimeout(()=>{cancelAnimationFrame(id);resolve()},85)});
    c.drawImage(v,0,0,W,H);stream.push(i,c.getImageData(0,0,W,H).data);
    $('pinProgress').value=(i-lo+1)/(hi-lo+1);
   }
   if(cancel||s!==a||old!==a.data)return;
   let result=Precision.pinned(a,stream.frames,f,q,r);
   if(result?.impact==null&&old.marks[4]==null&&!old.auto.proxy){
    // Honour the tap. A valid arc elsewhere on the court must not replace it.
    const partial=Replay.descent(a,stream.frames,[],r);
    const point=partial?.path.find(p=>p.f===f);
    const head=P(a,f)[1];
    if(point&&Math.hypot(point.x-q.x,point.y-q.y)<.48*r&&
       (!head||Math.hypot(head.x-q.x,head.y-q.y)>.72*r)){
     result={path:partial.path,impact:null,partial};
    }
   }
   if(!result){msg='연속된 공을 찾지 못해 그대로 두었어요. 공이 손이나 몸과 떨어진 장면에서 다시 선택하세요.';return}
   const next=JSON.parse(JSON.stringify(old));delete next.auto.proof;
   Precision.apply({...a,data:next},result);
   if(result.partial){
    next.auto.descent=result.partial.end;
    if(result.partial.turn)next.auto.bend=result.partial.end;
   }
   checkpoint();prior=old;undo=next;a.data=next;
   zoom=false;showOverlays=true;
   msg='공 경로 '+result.path.length+'프레임 확인 · '+(result.impact==null?'타격 시점은 미확인':'공을 다시 추적했어요.');
  }catch{msg='영상을 읽지 못해 기존 경로를 유지했어요.'}
  finally{
   if(s===a)try{await moveTo(a,f)}catch{a.f=frame(a,v.currentTime)}
   v.onseeked=handler;busy=false;dialog.close();refresh();
   if(msg){note.textContent=msg;say(msg)}
  }
 }
 C.addEventListener('click',e=>{
  if(!active||active!==s.data||busy)return;
  e.stopImmediatePropagation();
  if(playing){stop();return}
  if(!s.unmap||s.v.seeking)return;
  const b=C.getBoundingClientRect(),k=Math.min(b.width/C.width,b.height/C.height);
  const q=s.unmap((e.clientX-b.left-b.width/2)/k+C.width/2,(e.clientY-b.top-b.height/2)/k+C.height/2);
  if(q.x>=0&&q.x<s.v.videoWidth&&q.y>=0&&q.y<s.v.videoHeight)run(q);
 },true);
 render();
 return {render,active:()=>active===s.data};
})();
