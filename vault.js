'use strict';
// Immutable Drive revisions. A fork is kept out of statistics until the athlete picks a head.
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(id);
function vaultHeads(files){
 const groups=new Map();
 for(const file of files){
  const p=file.appProperties;
  if(!p||!validId(p.attempt)||!validId(file.id))continue;
  const key=p.player+'/'+p.attempt;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(file);
 }
 return [...groups.values()].map(versions=>{
  versions.sort((a,b)=>b.createdTime.localeCompare(a.createdTime)||b.id.localeCompare(a.id));
  const refs=new Set(versions.flatMap(v=>Object.entries(v.appProperties).filter(([k])=>/^parent\d+$/.test(k)).map(([,id])=>id)));
  const heads=versions.filter(v=>!refs.has(v.id));
  return {versions,heads,latest:heads.length===1?heads[0]:null};
 });
}
function compactValues(values){
 const out={},data=JSON.stringify(values);
 for(let i=0;i<data.length;i+=100)out['m'+i/100]=data.slice(i,i+100);
 return out;
}
function cleanSummary(v){
 if(!v||Array.isArray(v)||typeof v!=='object'||!Object.entries(v).every(([k,n])=>Object.hasOwn(logFields,k)&&Number.isFinite(n)&&Math.abs(n)<1e9))throw Error('지표 형식 오류');
 return v;
}
function unpack(p){
 let data='';
 for(let i=0;i<16&&p['m'+i]!=null;i++)data+=p['m'+i];
 return cleanSummary(JSON.parse(data||'{}'));
}
function createVault({api,who,notice,action,available}){
 let files=[],owner=null,ticket=0,loading=false,online=false,links=new WeakMap(),videos=new WeakMap();
 const key=()=>player().toString(),active=()=>!!who();
 const note=t=>{$('vaultNote').textContent=t;$('hubStatus').textContent=t};
 const props=f=>f.appProperties||{};
 const privateFile=f=>validId(f.id)&&f.shared===false&&f.ownedByMe===true&&!f.trashed;
 const fields='id,name,size,mimeType,createdTime,appProperties,ownedByMe,shared,trashed';
 const groups=()=>vaultHeads(files.filter(v=>props(v).player===key()&&['analysis','summary'].includes(props(v).kind)));
 function history(){
  if(!active())return null;
  return groups().flatMap(({latest})=>{
   if(!latest)return [];
   const p=props(latest);
   try{
    const values=unpack(p);
    if(!Object.keys(values).length||!Number.isFinite(new Date(+p.when).getTime()))return [];
    return [{when:+p.when,values,kind:p.sport,id:p.attempt}];
   }catch{return []}
  }).sort((a,b)=>a.when-b.when);
 }
 async function list(q){
  let page='',all=[];
  do{
   const r=await (await api('?spaces=drive&fields=nextPageToken,incompleteSearch,files('+fields+')&pageSize=100&q='+encodeURIComponent("trashed=false and 'me' in owners and "+q)+(page?'&pageToken='+encodeURIComponent(page):''))).json();
   if(r.incompleteSearch||!Array.isArray(r.files))throw Error('목록이 불완전합니다. 다시 동기화하세요.');
   all.push(...r.files.filter(privateFile));page=r.nextPageToken;
  }while(page);
  return all;
 }
 async function sync(){
  const id=++ticket,session=who();
  if(!session)return;
  loading=true;note('내 Drive에서 기록을 불러오는 중…');
  try{
   const result=await list("appProperties has { key='volleyLab' and value='v30' }");
   if(id!==ticket||session!==who())return;
   files=result;online=true;render();note('동기화 완료 · '+new Date().toLocaleTimeString('ko-KR'));
  }catch{
   if(id===ticket){online=false;note('동기화 실패 · 기존 목록이 남아 있을 수 있습니다. 연결 후 새로고침하세요.')}
  }finally{if(id===ticket)loading=false}
 }
 async function folder(name,role,parent='root'){
  const candidates=await list("mimeType='application/vnd.google-apps.folder' and appProperties has { key='volleyLab' and value='"+role+"' } and '"+parent+"' in parents");
  if(candidates.length)return candidates[0].id;
  const f=await (await api('?fields='+fields,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   name,parents:[parent],mimeType:'application/vnd.google-apps.folder',appProperties:{volleyLab:role}
  })})).json();
  if(!privateFile(f))throw Error('개인 폴더 권한을 확인하세요.');
  return f.id;
 }
 async function destination(kind){
  const root=await folder('Volley Lab','records');
  return folder(({movie:'원본 영상',analysis:'분석 기록',goal:'훈련 목표',summary:'성장 요약'})[kind],kind,root);
 }
 async function put(name,p,body){
  const original=p.kind==='movie',type=original?body.type||'video/mp4':'application/json';
  if(!original)checkSize(new Blob([body]).size);
  const metadata={name,mimeType:type,appProperties:{...p,volleyLab:'v30'},parents:[await destination(p.kind)]};
  let f;
  if(original){
   const session=who();
   const start=await api('?uploadType=resumable&fields='+fields,{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':type,'X-Upload-Content-Length':String(body.size)},body:JSON.stringify(metadata)},true);
   const url=new URL(start.headers.get('Location'));
   if(url.origin!=='https://www.googleapis.com'||!url.pathname.startsWith('/upload/drive/')||session!==who())throw Error('업로드 연결을 확인하세요.');
   const result=await fetch(url.href,{method:'PUT',redirect:'error',cache:'no-store',headers:{'Content-Type':type},body});
   if(!result.ok||session!==who())throw Error('영상 전송을 확인하지 못했습니다. 목록을 새로고침하세요.');
   f=await result.json();
  }else{
   const boundary='vl_'+crypto.randomUUID().replaceAll('-','');
   const data=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(metadata),
    '--'+boundary,'Content-Type: application/json; charset=UTF-8','',body,'--'+boundary+'--',''].join('\r\n');
   f=await (await api('?uploadType=multipart&fields='+fields,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body:data},true)).json();
  }
  if(!privateFile(f)||!who())throw Error('저장 결과를 확인하세요. 공유된 파일은 제외됩니다.');
  files.push(f);return f;
 }
 function bind(a,id){
  if(validId(id)){videos.set(a.file,id);change()}
 }
 async function upload(a){
  if(!a.file||videos.has(a.file))return;
  const file=a.file;
  if(!confirm($('account').textContent+'의 내 Drive에 원본 '+file.name+' ('+(file.size/1e6).toFixed(1)+' MB)을 업로드할까요? 촬영된 사람의 동의와 저장 공간을 확인하세요.'))return;
  note('영상 업로드 중 · 이 창을 유지하세요.');
  const f=await put(file.name,{kind:'movie'},file);
  bind(a,f.id);render();note('원본 저장 완료 · 분석 저장을 누르면 영상과 기록이 연결됩니다.');
 }
 function link(a){
  if(!links.has(a))links.set(a,{player:key(),attempt:crypto.randomUUID(),when:Date.now(),auto:false});
  return links.get(a);
 }
 const stateOf=a=>JSON.stringify([videos.get(a.file),a.data]);
 function pending(a){const l=links.get(a);return !!l&&(l.saving||l.auto&&l.last!==stateOf(a))}
 async function save(a,automatic=false){
  if(!a.file||!automatic&&(a!==s||cmp()))throw Error('먼저 영상을 여세요.');
  const l=link(a),session=who();
  if(l.player!==key())throw Error('선수 '+l.player+'의 시도입니다. 선수 번호를 맞추거나 새 시도로 분리하세요.');
  const movie=videos.get(a.file)||'',state=stateOf(a);
  if(!automatic&&!confirm($('account').textContent+' · 선수 '+key()+'의 분석 좌표와 측정값을 저장할까요? '+(movie?'연결된 원본은 다시 업로드하지 않습니다.':'원본은 전송되지 않으며 복원할 때 직접 열어야 합니다.')))return;
  const info=snapshot(a),summary=singleReport(a),body=JSON.stringify(info);
  if(l.last===state)return note('이미 저장한 내용입니다.');
  const p={kind:'analysis',sport:summary.kind,player:l.player,attempt:l.attempt,slot:String(a.i),when:String(l.when),...compactValues(summary.values)};
  if(movie)p.movie=movie;
  if(l.parent)p.parent0=l.parent;
  l.saving=true;note('Drive에 분석을 저장하는 중…');
  try{
   const f=await put(labels[a.i]+'_'+a.name.slice(0,65)+'_'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',p,body);
   if(session!==who())return;
   l.last=state;l.parent=f.id;
   await sync();
   const conflict=groups().some(g=>!g.latest&&g.versions.some(v=>v.id===f.id));
   if(conflict)l.auto=false;
   note(conflict?'동시 수정본을 모두 보존했습니다. 대시보드에서 사용할 버전을 선택하세요.':online?'분석 저장 완료 · 같은 시도의 수정본은 한 번만 집계합니다.':'저장 완료 · 목록 동기화를 다시 시도하세요.');
  }catch(err){l.auto=false;note('저장 실패 · 자동 저장을 중지했습니다. 기기 저장 후 새로고침하세요.');throw err}
  finally{l.saving=false;change();if(a!==s&&l.auto&&pending(a))schedule(a,l)}
 }
 function change(){
  if(!active())return;
  const a=s,l=links.get(a);
  $('vaultTools').hidden=cmp()||!a.file;
  $('putMovie').disabled=!!videos.get(a.file);
  $('putMovie').textContent=videos.has(a.file)?'Drive 원본 연결됨':'원본 영상 업로드';
  $('autoDrive').checked=!!l?.auto;
  if(l?.auto&&!l.saving)schedule(a,l);
 }
 function schedule(a,l){
  if(l.auto){
   clearTimeout(l.timer);
   if(l.last!==stateOf(a)){
    note('분석 변경됨 · 자동 저장 대기 중');
    const flush=()=>{
     if(!clips.includes(a)||!l.auto||links.get(a)!==l||!active()||l.last===stateOf(a))return;
     if(!available()||loading||key()!==l.player){l.timer=setTimeout(flush,3000);return}
     run(()=>save(a,true));
    };
    l.timer=setTimeout(flush,5000);
   }
  }
 }
 function disconnect(){
  ticket++;files=[];online=loading=false;
  for(const a of clips){const l=links.get(a);if(l){clearTimeout(l.timer);l.auto=false}}
  $('vaultBar').hidden=true;
  for(const id of ['hub','summarySheet','historySheet'])if($(id).open)$(id).close();
  for(const id of ['vaultCount','vaultNote','attempts','movies','hubStatus','summaryView','logList','goalText','routine','delta','totals'])$(id).textContent='';
  reportSet=[];$('targetValue').value='';
 }
 function forget(){owner=null;links=new WeakMap();videos=new WeakMap()}
 function allow(sub){
  if(owner&&owner!==sub){
   if(clips.some(a=>a.file)){
    if(busy||!confirm('계정이 바뀌었습니다. 이전 계정의 영상과 저장하지 않은 편집을 닫고 전환할까요?'))return false;
    for(const a of clips)if(a.file){a.v.remove?.();URL.revokeObjectURL(a.v.src)}
    clips=[0,1,2,3,4].map(blank);tab(2);
   }
   forget();
  }
  owner=sub;return true;
 }
 async function connect(){
  $('vaultBar').hidden=false;$('profile').value='1';change();await sync();
 }
 async function media(id,video){
  if(!validId(id))throw Error('파일 ID 오류');
  const path='/'+id;
  const meta=await (await api(path+'?fields='+fields+'&supportsAllDrives=true')).json();
  if(video?!meta.mimeType.startsWith('video/'):!privateFile(meta))throw Error('파일 접근 권한이나 형식을 확인하세요.');
  if(!video)checkSize(+meta.size);
  if(video&&+meta.size>180000000&&!confirm('큰 영상을 메모리로 불러옵니다. 계속할까요?'))return;
  const blob=await (await api(path+'?alt=media&supportsAllDrives=true')).blob();
  if(video)return new File([blob],meta.name,{type:meta.mimeType});
  checkSize(blob.size);return JSON.parse(await blob.text());
 }
 async function openItem(f,slot){
  const p=props(f),original=p.kind==='movie',movie=original?f.id:p.movie;
  const a=s,selected=idx,session=who();
  note('영상과 기록을 확인하는 중…');
  const record=original?null:await media(f.id,false);
  if(record&&(!record.data||!Number.isFinite(record.data.fps)||record.data.fps<=0||record.data.fps>1000))throw Error('분석 기록 오류');
  const file=movie?await media(movie,true):null;
  if(movie&&!file)return note('열기를 취소했습니다.');
  if(a!==s||busy||selected!==idx||session!==who())throw Error('탭 또는 계정이 바뀌었습니다.');
  if(!movie&&!clips[slot].file)throw Error('원본 연결이 없습니다. 해당 분석 탭에 같은 영상을 먼저 여세요.');
  if(!movie&&pending(clips[slot]))throw Error('먼저 저장을 완료하세요.');
  if(!movie&&!confirm('현재 영상의 좌표를 이 기록으로 교체할까요?'))return;
  if(!isAttack(slot))window.quickAnalyze?.expert();
  tab(slot);
  if(movie){
   const next=await openVideo(file,!!record);
   if(!next||session!==who())return note('영상 열기를 중단했습니다.');
   bind(next,movie);
  }
  if(record){
   const old=links.get(s),prev={fps:s.data.fps,n:s.n};
   links.delete(s);
   if(!s.pts&&movie){s.data.fps=record.data.fps;s.n=Math.round(s.v.duration*s.data.fps)}
   try{restoreRecord(record)}catch(err){
    s.data.fps=prev.fps;s.n=prev.n;if(old)links.set(s,old);throw err;
   }
   editHistory=[];
   links.set(s,{attempt:p.attempt,when:+p.when,player:p.player,parent:f.id,auto:false,last:stateOf(s)});
   $('profile').value=p.player;
  }
  $('hub').close();change();note(record?'분석을 복원했습니다. 촬영 조건과 자동 저장 여부를 확인하세요.':'영상을 열었습니다.');
 }
 async function resolve(f){
  if(!confirm('이 버전을 현재 기록으로 복구할까요? 다른 버전은 계속 보관합니다.'))return;
  await sync();
  const group=groups().find(g=>g.versions.some(v=>v.id===f.id));
  if(!online||!group||group.heads.length>8)throw Error('목록을 다시 확인하세요.');
  const p={...props(f)};
  for(const k of Object.keys(p))if(k.startsWith('parent'))delete p[k];
  group.heads.forEach((v,i)=>p['parent'+i]=v.id);
  const data=await media(f.id,false);
  const next=await put('복구_'+f.name.slice(-110),p,JSON.stringify(data));
  for(const a of clips){
   const l=links.get(a);
   if(l?.attempt===p.attempt&&l.player===p.player){l.auto=false;if(l.parent===f.id)l.parent=next.id}
  }
  change();await sync();note('복구본을 만들었습니다. 이어서 편집하려면 복구본을 열어 주세요.');
 }
 function run(fn){
  const job=async a=>{
   try{await fn(a)}catch(e){note(e.message||'연결을 확인하세요.');throw e}
  };
  job.allowCompare=true;return action(job);
 }
 function button(label,fn){
  const b=tag('button',label);b.onclick=()=>run(fn);return b;
 }
 function item(f,group){
  const p=props(f),row=tag('div','','vaultFile');
  const date=new Date(f.createdTime).toLocaleString('ko-KR');
  const title=p.kind==='movie'?f.name:p.kind==='summary'?'복원한 성장 요약':f.name.replace(/_\d{4}-\d\d-\d\dT.*\.json$/,'');
  row.append(tag('b',title),tag('small',date));
  const tools=tag('div','','tools');
  if(p.kind==='movie')tools.append(button('현재 탭에 열기',()=>openItem(f,s.i)));
  else if(p.kind==='analysis'){
   const spike=p.sport==='spike';
   tools.append(button('A 열기',()=>openItem(f,spike?2:0)),button('B 열기',()=>openItem(f,spike?4:1)));
   if(!p.movie)row.append(tag('small','원본 별도 · 같은 영상 필요'));
   if(group.latest!==f)tools.append(button(group.latest?'이 버전 복구':'이 버전 선택',()=>resolve(f)));
   tools.append(button('JSON',async()=>download(new Blob([JSON.stringify(await media(f.id,false))],{type:'application/json'}),'VolleyLab-analysis.json')));
  }
  row.append(tools);return row;
 }
 function library(){
  const list=$('attempts'),movies=$('movies'),all=groups().sort((a,b)=>+props(b.versions[0]).when- +props(a.versions[0]).when);
  list.replaceChildren();movies.replaceChildren();
  for(const group of all){
   const {latest,heads,versions}=group;
   if(!latest)list.append(tag('p','동시 수정 · 통계 보류 중. 사용할 버전을 선택하세요.','warning'));
   for(const f of heads)list.append(item(f,group));
   const prior=versions.filter(v=>!heads.includes(v));
   if(prior.length){
    const details=tag('details','');details.append(tag('summary','이전 버전 '+prior.length+'개'));
    details.ontoggle=()=>{if(details.open&&details.childElementCount===1)for(const v of prior)details.append(item(v,group))};
    list.append(details);
   }
  }
  if(!all.length)list.append(tag('p','기기 영상 또는 Drive 영상을 열고 분석 저장을 누르세요.','note'));
  const originals=files.filter(f=>props(f).kind==='movie');
  movies.append(tag('h3','업로드한 원본 '+originals.length+'개'));
  for(const v of originals)movies.append(item(v));
  $('vaultCount').textContent='선수 '+key()+' · 분석 '+history().length+'회 · 원본 '+originals.length+'개'+(all.some(g=>!g.latest)?' · 충돌 확인':'');
 }
 const metric=()=>$('measure').value;
 function trend(){
  const k=metric(),[label,unit]=logFields[k],days=+$('period').value;
  const entries=history().filter(v=>!days||v.when>=Date.now()-86400000*days);
  const data=entries.filter(v=>v.values[k]!=null).map(v=>v.values[k]);
  const summary=[['스파이크',entries.filter(e=>e.kind==='spike').length+'회'],['토스',entries.filter(e=>e.kind==='toss').length+'회'],['최근 값',data.length?data.at(-1)+unit:'—']];
  $('totals').replaceChildren();
  for(const [name,value] of summary){
   const card=tag('div','');card.append(tag('small',name),tag('b',value));$('totals').append(card);
  }
  const canvas=$('growth'),pen=canvas.getContext('2d');
  canvas.hidden=!data.length;pen.clearRect(0,0,800,200);
  const min=Math.min(...data),max=Math.max(...data);
  const goal=files.filter(f=>props(f).kind==='goal'&&props(f).player===key()&&props(f).field===k)
   .sort((a,b)=>b.createdTime.localeCompare(a.createdTime)||b.id.localeCompare(a.id))[0];
  const target=goal?+props(goal).value:null;
  $('targetValue').value=target??'';
  $('goalText').textContent=target==null?'같은 조건에서 비교할 개인 목표를 정하세요.':label+' 목표 '+target+unit+(data.length?' · 최근 값과 차이 '+Math.abs(target-data.at(-1)).toFixed(2)+unit:'');
  const diff=data.length?+(data.at(-1)-data[0]).toFixed(3):0;
  $('delta').textContent=data.length?label+' · 시간순 '+data.length+'건 · '+data[0]+unit+' → '+data.at(-1)+unit+' ('+(diff>0?'+':'')+diff+unit+')':'이 기간에 해당 지표가 없습니다. 지표나 기간을 바꿔 보세요.';
  const measured=entries.filter(e=>e.values[k]!=null);
  const bins=new Map();
  for(const e of measured){
   const d=new Date(e.when),bucket=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+(days===7||days===30?'-'+String(d.getDate()).padStart(2,'0'):'');
   if(!bins.has(bucket))bins.set(bucket,[]);
   bins.get(bucket).push(e.values[k]);
  }
  const means=[...bins].map(([date,v])=>[date+' · '+v.length+'건',+(v.reduce((x,y)=>x+y,0)/v.length).toFixed(3)+unit]);
  $('averages').replaceChildren(...means.map(([date,n])=>tag('p',date+' 평균 '+n,'note')));
  if(data.length){
   for(const [y,n] of (min===max?[[99,min]]:[[33,max],[138,min]])){
    line(pen,{x:105,y},{x:770,y},'#434351',2);text(pen,String(n),9,y+6,white,25);
   }
   text(pen,logDate(measured[0].when),15,184,white,24);
   if(data.length>1)text(pen,logDate(measured.at(-1).when),590,184,white,24);
   let prev;
   data.forEach((n,i)=>{
    const q={x:data.length===1?420:110+650*i/(data.length-1),y:max===min?99:138-105*(n-min)/(max-min)};
    if(prev)line(pen,prev,q,pink,4);dot(pen,q,5,pink);prev=q;
   });
  }
  const tips=patterns(entries);
  if(!tips.length&&entries.some(e=>e.kind==='spike'))tips.push('비슷한 높이의 토스로 3회 촬영해 공 정점과 도약 시차를 비교하세요.');
  if(k==='accuracy'||k==='gap'||k==='flight')tips.push('같은 위치에서 백토스를 5회 반복하고 공 도착점과 목표 사이의 거리 변화를 확인하세요.');
  else if(['turn','link','arm','elbow','shoulderRange','hipRange'].includes(k))tips.push('모의 스윙 3회 후 같은 각도로 촬영해 골반, 어깨, 팔꿈치와 손목 속도 정점을 비교하세요.');
  else tips.push('다음 훈련에서 같은 촬영 조건으로 3회 더 기록하고 '+label+'의 변화를 확인하세요.');
  $('routine').replaceChildren(...tips.map(t=>tag('p',t,'note')));
  $('growthPDF').onclick=()=>download(makePdf(reportPages([{name:'선수 '+key()+' · '+$('period').selectedOptions[0].textContent,rows:[...summary,...means.slice(-12)],stages:[],tips:[$('delta').textContent,$('goalText').textContent,...tips]}])),'VolleyLab-growth.pdf');
 }
 function render(){
  if(!active())return;
  library();trend();$('hubPlayer').value=key();
 }
 for(const [k,[name,unit]] of Object.entries(logFields))$('measure').add(new Option(name+' ('+unit+')',k));
 $('measure').value='airtime';
 $('period').onchange=$('measure').onchange=trend;
 $('putGoal').onclick=()=>run(async()=>{
  const field=metric(),value=$('targetValue').value;
  if(!value||!Number.isFinite(+value)||Math.abs(+value)>1e6)throw Error('목표 수치를 확인하세요.');
  await put('훈련목표_'+field+'.json',{kind:'goal',player:key(),field,value:String(+value)},JSON.stringify({field,value:+value}));
  render();note('목표를 Drive에 저장했습니다.');
 });
 $('summaryBackup').onclick=()=>download(new Blob([JSON.stringify({format:'volley-growth/1',entries:history()})],{type:'application/json'}),'VolleyLab-growth.json');
 $('recoverSummary').onchange=e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  run(async()=>{
   checkSize(file.size);
   const {format,entries}=JSON.parse(await file.text());
   if(format!=='volley-growth/1'||!Array.isArray(entries)||!entries.length||entries.length>3000)throw Error('요약 파일을 확인하세요.');
   const selected=key();await sync();
   if(!online||selected!==key())throw Error('동기화 후 다시 시도하세요.');
   const seen=new Set(groups().map(g=>props(g.versions[0]).attempt));
   const rows=[];
   for(const {id,kind,when,values} of entries){
    if(!validId(id)||!['toss','spike'].includes(kind)||!Number.isSafeInteger(when)||when<0||when>Date.now()+86400000)throw Error('요약 기록 오류');
    if(seen.has(id))continue;
    seen.add(id);rows.push({id,kind,when,values:cleanSummary(values)});
   }
   if(!rows.length)return note('모든 기록이 이미 있습니다.');
   if(!confirm('선수 '+selected+'에 없는 요약 '+rows.length+'건을 Drive에 추가할까요? 원본과 좌표는 포함되지 않습니다.'))return;
   for(const r of rows)await put('성장요약_'+r.id+'.json',{kind:'summary',player:selected,attempt:r.id,sport:r.kind,when:String(r.when),...compactValues(r.values)},JSON.stringify(r));
   await sync();
  });
 };
 $('profile').onchange=()=>{
  if(!active())return;
  if(clips.some(pending)){$('hubPlayer').value=$('profile').value=links.get(clips.find(pending)).player;say('자동 저장을 먼저 마치세요.');return}
  for(const a of clips)if(links.has(a))links.get(a).auto=false;
  render();change();
 };
 $('hubPlayer').onchange=()=>{$('profile').value=$('hubPlayer').value;$('profile').onchange()};
 $('hubRefresh').onclick=()=>run(sync);
 $('hubOpen').onclick=()=>{
  if(!active()||busy)return;
  stop();$('hub').scrollTop=0;render();$('hub').showModal();if(!loading)run(sync);
 };
 $('putMovie').onclick=()=>run(async a=>{if(!cmp())await upload(a)});
 $('autoDrive').onchange=()=>{
  if(!active()||!s.file||cmp())return;
  const l=link(s);
  if($('autoDrive').checked&&(l.player!==key()||!confirm('선수 '+key()+'의 현재 시도를 편집한 뒤 5초 후마다 변경된 좌표와 수치를 내 Drive에 새 버전으로 저장할까요? 이 탭의 현재 시도에만 적용되며 원본은 제외됩니다.'))){
   $('autoDrive').checked=false;return;
  }
  l.auto=$('autoDrive').checked;clearTimeout(l.timer);
  note(l.auto?'자동 저장 사용 중':'자동 저장 해제');change();
 };
 $('splitTry').onclick=()=>{
  if(!s.file||busy||pending(s))return say('저장 대기 여부를 확인하세요.');
  if(!confirm('현재 좌표를 유지하고 다음 저장부터 별도 시도로 집계할까요?'))return;
  links.delete(s);change();note('새 시도 · 다음 저장 때 별도로 집계됩니다.');
 };
 window.addEventListener?.('beforeunload',e=>{if(clips.some(pending)){e.preventDefault();e.returnValue=''}});
 return {connect,disconnect,forget,allow,save,change,pending,history,bind,active};
}
