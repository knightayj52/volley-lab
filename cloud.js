'use strict';
// Store only analysis data. Credentials and source URLs never enter an export.
function snapshot(a=s){
 if(!a.file||!clips.includes(a)||!isAttack(a.i)&&a.i!==0&&a.i!==1)throw Error('먼저 영상을 선택하세요.');
 return {format:'volley-lab/1',i:a.i,name:a.name,size:a.file.size,width:a.v.videoWidth,height:a.v.videoHeight,
  duration:a.v.duration,data:a.data};
}
function checkSize(n){if(n>4800000)throw Error('4.8 MB 이하의 분석 기록만 열거나 저장할 수 있습니다.')}
function restoreRecord(r){
 if(busy||cmp()||!s.file)throw Error('분석할 영상을 먼저 여세요.');
 if(!r||(r.i!==idx&&!(isAttack(idx)&&isAttack(r.i)))||r.name!==s.name||r.size!==s.file.size||
   (r.width!=null&&(s.v.videoWidth!==r.width||s.v.videoHeight!==r.height||Math.abs(s.v.duration-r.duration)>.05)))
  throw Error('기록을 저장할 때 사용한 탭과 원본 영상이 맞는지 확인하세요.');
 const bad=()=>{throw Error('분석 기록의 형식이나 좌표가 잘못되었습니다.')};
 const d=r.data;
 if(!d||!Array.isArray(d.marks)||d.marks.length>modes().length||!Array.isArray(d.ref)||d.ref.length>4||
  ![6,7].includes(d.hand)||!d.points||typeof d.points!=='object'||!Number.isFinite(d.fps)||d.fps<=0||d.fps>1000)bad();
 if(Math.abs(d.fps-s.data.fps)>.0001)throw Error('기록과 영상의 FPS가 다릅니다. FPS를 확인하세요.');
 const valid=f=>Number.isInteger(f)&&f>=0&&f<s.n;
 let last=-1;
 for(const f of d.marks)if(f!=null){if(!valid(f)||f<last)bad();last=f}
 const point=p=>{
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>s.v.videoWidth||p.y>s.v.videoHeight)bad();
  if(p.quality!=null&&(!Number.isInteger(p.quality)||p.quality<0||p.quality>100))bad();
  return {x:p.x,y:p.y,h:!!p.h,a:!!p.a,...(p.quality!=null?{quality:p.quality}:{}),...(p.filled?{filled:true}:{}),...(p.h&&p.fit?{fit:true}:{}),...(p.h&&p.agreed?{agreed:true}:{})}
 };
 const safe={marks:d.marks.slice(),hand:d.hand,fps:d.fps,ref:d.ref.map(p=>p?point(p):null),points:{}};
 if(!isAttack(idx)&&d.goal)safe.goal=point(d.goal);
 if(isAttack(idx)&&d.auto&&typeof d.auto==='object'){
  safe.auto={near:d.auto.near===true};
  for(const k of ['balls','frames','jumps','filled','recovered'])if(Number.isInteger(d.auto[k])&&d.auto[k]>=0&&d.auto[k]<=s.n)safe.auto[k]=d.auto[k];
  if(d.track){
   safe.track={};
   for(const [f,p] of Object.entries(d.track)){
    if(!valid(+f)||String(+f)!==f)bad();
    safe.track[f]=point(p);if(p.rear)safe.track[f].rear=point(p.rear);
   }
  }
  if(Number.isFinite(d.auto.scale)&&d.auto.scale>0&&d.auto.scale<Math.max(s.v.videoHeight,s.v.videoWidth))safe.auto.scale=d.auto.scale;
  const band=d.auto.kneeBand;
  if(Array.isArray(band)&&band.length===2&&band.every(n=>Number.isInteger(n)&&n>=0&&n<=180)&&band[0]<=band[1])safe.auto.kneeBand=band.slice();
  if(valid(d.auto.isolated))safe.auto.isolated=d.auto.isolated;
  for(const key of ['turn','lift','soles','pinned','indirect'])if(d.auto[key]===true)safe.auto[key]=true;
  if(d.zones){
   safe.zones={};
   for(const [f,q] of Object.entries(d.zones)){
    if(!valid(+f)||String(+f)!==f||!Number.isFinite(q.size)||q.size<=0||q.size>Math.max(s.v.videoWidth,s.v.videoHeight))bad();
    safe.zones[f]={...point(q),size:q.size};
   }
  }
  if(valid(d.auto.descent)&&d.points[d.auto.descent]?.[0]){
   safe.auto.descent=d.auto.descent;
   if(d.auto.bend===d.auto.descent)safe.auto.bend=d.auto.bend;
   const jump=d.auto.jump;
   if(valid(jump?.peak)&&safe.auto.bend===d.marks[4]&&safe.auto.scale)
    safe.auto.jump={peak:jump.peak,recovered:valid(jump.recovered)?jump.recovered:0};
  }
  if(valid(d.auto.bodyPeak)&&d.marks[2]!=null&&d.marks[2]<=d.auto.bodyPeak&&d.auto.bodyPeak<d.marks[5])safe.auto.bodyPeak=d.auto.bodyPeak;
  if(valid(d.auto.set))safe.auto.set=d.auto.set;
  if(d.auto.proxy){
   const {take,land,peak,hit}=d.auto.proxy;
   if(![take,land,peak].every(valid)||take>peak||peak>=land||hit!=null&&(!valid(hit)||hit<take||hit>land))bad();
   safe.auto.proxy={take,land,peak,hit};
   if(d.auto.proxy.shoe===true&&land>take&&take<peak)safe.auto.proxy.shoe=true;
  }
 }
 safe.confirmed=false;
 if(d.contact!=null){
  if(!isAttack(idx)||!valid(d.contact.f)||d.contact.f!==safe.marks[4])bad();
  const {x,y}=point(d.contact);
  safe.contact={x,y,f:d.contact.f};
 }
 if(d.spin&&isAttack(idx)){
  const {start,end,turns}=d.spin;
  if(!valid(start)||start<(safe.marks[4]??Infinity)||end!=null&&(!valid(end)||end<=start)||turns!=null&&(!Number.isInteger(turns)||turns<1||turns>100))bad();
  safe.spin={start,end,turns};
 }
 for(const [f,ps] of Object.entries(d.points)){
  if(!valid(+f)||String(+f)!==f||!ps||typeof ps!=='object')bad();
  const group=safe.points[f]={};
  for(const [i,p] of Object.entries(ps)){if(!/^(?:[0-9]|1[0-3])$/.test(i))bad();group[i]=point(p);
   if(p.bounds!=null){
    if(!['6','7'].includes(i)||!p.h||!p.fit||!Array.isArray(p.bounds)||p.bounds.length!==2||
       !p.bounds.every(x=>Number.isInteger(x)&&x>=0&&x<=180)||p.bounds[0]>p.bounds[1]||p.bounds[1]-p.bounds[0]>38)bad();
    group[i].bounds=p.bounds.slice();
   }
   if(p.world!=null){
    if(!['2','3','8','9'].includes(i)||!Array.isArray(p.world)||p.world.length!==3||!p.world.every(x=>Number.isFinite(x)&&Math.abs(x)<10))bad();
    group[i].world=p.world.slice();
   }}
 }
 if(isAttack(idx)){
  for(const key of ['release','apex'])if(d[key]!=null){if(!valid(d[key]))bad();safe[key]=d[key]}
  if(d.radius!=null){if(!Number.isFinite(d.radius)||d.radius<10||d.radius>500)bad();safe.radius=d.radius}
  if(d.steps!=null){
   if(!Array.isArray(d.steps)||d.steps.length>3)bad();
   safe.steps=d.steps.map(q=>{
    if(!q||![12,13].includes(q.k)||!valid(q.f))bad();
    return {k:q.k,f:q.f};
   });
  }
  if(d.hands!=null){
   if(typeof d.hands!=='object'||Array.isArray(d.hands))bad();
   safe.hands={};
   for(const [f,hand] of Object.entries(d.hands)){
    if(!valid(+f)||String(+f)!==f||!Array.isArray(hand)||hand.length!==21)bad();
    safe.hands[f]=hand.map(q=>{const {x,y}=point(q);return {x,y}});
   }
  }
 }
 stop();checkpoint();s.data=safe;if(safe.auto&&window.quickAnalyze?.simple())zoom=true;preview=-1;showOverlays=true;refresh();seek(safe.auto?.proxy?.hit??safe.marks.find(Number.isInteger)??0);say('분석 기록을 불러왔습니다.');
}
(()=>{
 const scope='https://www.googleapis.com/auth/drive.file';
 const {fields,valid,select}=deviceSettings;
 const defaults=select(window.VOLLEY_GOOGLE);
 // Only the public OAuth identifier is needed for user-authorized Drive calls.
 const published=typeof defaults.clientId==='string'&&/^\d{5,20}-[\w-]+\.apps\.googleusercontent\.com$/.test(defaults.clientId);
 const canLogin=()=>published||valid(config);
 if(published&&!defaults.projectNumber)defaults.projectNumber=defaults.clientId.split('-')[0];
 let config=defaults,session=null,expiry,op=false,oauthBusy=false,serial=0;
 let saved=false,storageError=false,writing=false,driveChecked=false;
 const notice=t=>{$('cloudProgress').textContent=t;$('cloudProgress').hidden=!t};
 const inputKeys=()=>Object.fromEntries(fields.map(k=>[k,$(k).value.trim()]));
 function status(){
  const mode=saved?'이 브라우저에 저장됨':config!==defaults?'이 탭에서만 사용':published?'사이트 기본 설정':'설정 필요';
  $('connection').textContent=[mode,session?'로그인됨':'로그인 전',driveChecked?'Drive 파일 읽기 확인':''].filter(Boolean).join(' · ');
  $('settings').classList.toggle('linked',canLogin());
  $('settings').hidden=$('setupLink').hidden=published;
  $('driveInfo').hidden=!published;
  const canPick=valid(config);
  $('driveInfo').textContent=canPick?'내가 선택한 파일과 Volley Lab에서 만든 파일만 이용합니다. 원본 업로드는 선택 사항입니다.':'기기 영상을 열어 내 Drive에 올리거나 기존 Volley Lab 기록을 이어서 분석하세요. 외부 파일 선택기는 연결되지 않았습니다.';
  $('drive').textContent=published&&!canPick?'내 영상 열기':'Drive에서 열기';
  $('cloudOpen').textContent=published&&!canPick?'내 영상 열기':'Google Drive';
  $('cloudLoad').textContent=published&&!canPick?'내 분석 열기':'Drive 기록 열기';
  $('configState').textContent=mode;
  $('storageNote').hidden=!storageError;
  $('resetConfig').hidden=!(saved||storageError||config!==defaults);
 }
 function scrub(){
  for(const k of fields) $(k).value='';
 }
 function buttonLabel(){
  $('applyConfig').textContent=$('remember').checked?'저장하고 적용':saved?'저장본 삭제 후 이 탭에 적용':'이 탭에 적용';
 }
 function setup(){
  if(published||busy||op||oauthBusy||writing)return;
  stop();scrub();status();
  $('remember').checked=saved;buttonLabel();
  for(const k of fields){
   $(k).required=!valid(config);
   $(k).placeholder=valid(config)?'변경할 때만 입력':'입력 필요';
  }
  $('origin').textContent=location.protocol==='file:'?'Google 연결은 GitHub Pages 또는 localhost에서 실행하세요.':'승인된 JavaScript 원본  '+location.origin;
  $('configError').textContent='';$('setup').showModal()
 }
 function lock(value){
  writing=value;
  for(const k of [...fields,'dismiss','remember','applyConfig','resetConfig','settings','login','drive','cloudOpen','cloudSave','cloudLoad'])$(k).disabled=value;
 }
 function apply(next){
  const changed=fields.some(k=>config[k]!==next[k]);
  if(changed){expire();driveChecked=false}
  config=next;scrub();$('setup').close();status();
  if(valid(config))prepareLogin();
 }
 $('settings').onclick=setup;
 $('setup').onclose=scrub;
 $('setup').oncancel=e=>{if(writing)e.preventDefault()};
 $('dismiss').onclick=()=>{scrub();$('setup').close()};
 $('remember').onchange=buttonLabel;
 $('resetConfig').onclick=async()=>{
  if(writing||!confirm('이 브라우저의 저장 설정과 이 탭의 Google 연결을 지울까요? 열린 영상과 분석 기록은 유지됩니다.'))return;
  lock(true);
  try{
   if(saved||storageError)await deviceSettings.clear();
   saved=false;storageError=false;expire();apply(defaults);
   notice('연결 설정을 초기화했습니다. 다른 탭의 임시 연결은 해당 탭을 닫으면 사라집니다.');
  }catch{
   $('configError').textContent='저장본을 지우지 못했습니다. 브라우저의 사이트 데이터 설정을 확인하세요.';
  }finally{lock(false)}
 };
 $('configForm').onsubmit=async e=>{
  e.preventDefault();if(writing)return;
  const next=inputKeys(),remember=$('remember').checked;
  for(const k of fields)if(!next[k])next[k]=config[k];
  const error=$('configError');error.textContent='';
  if(!valid(next))return error.textContent='웹 클라이언트 ID, 제한된 API 키, 프로젝트 번호 형식과 세 값이 같은 프로젝트인지 확인하세요.';
  if(!remember&&saved&&!confirm('이 브라우저의 저장본을 삭제하고 현재 탭에서만 사용할까요?'))return;
  lock(true);
  try{
   if(remember)await deviceSettings.save(next);
   else if(saved)await deviceSettings.clear();
   if(remember||saved)storageError=false;
   saved=remember;apply(next);
   const text=remember?'이 브라우저에 설정을 저장했습니다.':'이 탭에 설정을 적용했습니다.';
   notice(text+(session?'':' Google 로그인을 누르세요.'));
  }catch{
   storageError=true;status();
   error.textContent=remember?'설정을 저장하지 못했습니다. 기억하기를 끄고 이 탭에서 사용해 보세요.':'저장본을 삭제하지 못했습니다. 설정이 변경되지 않았습니다.';
  }finally{lock(false)}
 };
 function script(url,ready){
  if(ready())return Promise.resolve();
  return new Promise((ok,no)=>{
   const t=document.createElement('script');t.async=true;t.src=url;
   const err=()=>no(Error('Google 연결 모듈을 읽지 못했습니다. 네트워크나 콘텐츠 차단 설정을 확인하세요.'));
   const timer=setTimeout(err,14000);
   t.onload=()=>{clearTimeout(timer);ready()?ok():err()};
   t.onerror=()=>{clearTimeout(timer);t.remove();err()};document.head.append(t);
  })
 }
 let gis;
 function prepareLogin(){
  if(!canLogin()||location.protocol==='file:')return;
  if(!gis)gis=script('https://accounts.google.com/gsi/client',()=>!!window.google?.accounts?.oauth2)
   .catch(err=>{gis=null;notice(err.message)});
  return gis
 }
 function expire(){
  vault.disconnect();
  serial++;clearTimeout(expiry);session=null;driveChecked=false;status();
  $('account').textContent='';$('driveStatus').hidden=true;$('login').hidden=false;
 }
 function logout(clear=true){
  if(busy||op)return say('작업이 끝난 후 다시 시도하세요.');
  if(clear&&clips.some(a=>a.file)&&!confirm('로그아웃하면 모든 탭의 영상과 저장하지 않은 분석 기록이 닫힙니다. 계속할까요?'))return;
  stop();expire();
  if(clear){
   vault.forget();
   for(const a of clips)if(a.file){a.v.remove?.();URL.revokeObjectURL(a.v.src)}
   clips=[0,1,2,3,4].map(blank);tab(2);zoom=false;refresh();
  }
  notice('이 앱에서 로그아웃했습니다.')
 }
 $('logout').onclick=()=>logout();
 function requireSession(){
  if(!session||Date.now()>session.until){expire();throw Error('Google 로그인이 만료됐습니다. 다시 연결하세요.')}
  return session
 }
 async function login(after){
  if(oauthBusy||op||busy||writing)return;
  if(!canLogin())return setup();
  if(location.protocol==='file:')return notice('Google 연결은 GitHub Pages나 localhost에서 열어야 합니다.');
  if(!window.google?.accounts?.oauth2){
   notice('로그인 모듈을 준비하고 있습니다.');await prepareLogin();
   if(window.google?.accounts?.oauth2)notice('준비되었습니다. Google 로그인을 다시 누르세요.');
   return
  }
  stop();oauthBusy=true;
  const id=++serial;
  const failure=msg=>{if(id===serial){oauthBusy=false;notice(msg)}};
  try{
   const client=google.accounts.oauth2.initTokenClient({
    client_id:config.clientId,scope:'openid email '+scope,include_granted_scopes:false,
    error_callback:()=>failure('로그인 창을 닫았거나 팝업이 차단되었습니다. 브라우저에서 팝업을 허용하세요.'),
    callback:async r=>{
     if(id!==serial)return;
     if(r.error==='access_denied')return failure('접근이 거부되었습니다. 계정 권한, 앱 공개 상태 또는 조직 정책을 확인하세요.');
     if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,scope))return failure('선택한 Drive 파일에 대한 권한이 필요합니다.');
     try{
      const info=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+r.access_token},cache:'no-store',redirect:'error'});
      if(!info.ok)throw Error();
      const user=await info.json();
      if(!user.email||!user.sub)throw Error();
      if(id!==serial)return;
      const ttl=Math.max(1000,(Number(r.expires_in)||3600)*1000-30000);
      if(!vault.allow(user.sub))return failure('이전 계정의 영상을 닫은 후 다시 로그인하세요.');
      session={token:r.access_token,until:Date.now()+ttl,sub:user.sub};
      expiry=setTimeout(()=>{expire();notice('Google 연결 시간이 끝났습니다. 분석은 유지됩니다. Drive를 쓰려면 다시 로그인하세요.')},ttl);
      $('account').textContent='Google Drive  ·  '+user.email;
      $('driveStatus').hidden=false;$('login').hidden=true;oauthBusy=false;status();notice('');
      await vault.connect();if(after&&session)after();
     }catch{failure('계정 확인에 실패했습니다. 이메일 권한과 Google 설정을 확인하세요.')}
    }
   });
   client.requestAccessToken({prompt:'select_account'});
  }catch{failure('Google 로그인 설정과 승인된 JavaScript 원본을 확인하세요.')}
 }
 $('login').onclick=()=>login();
 async function api(path,options={},upload=false){
  const current=requireSession();
  const response=await fetch('https://www.googleapis.com/'+(upload?'upload/':'')+'drive/v3/files'+path,{
   ...options,cache:'no-store',redirect:'error',headers:{...options.headers,Authorization:'Bearer '+current.token}
  });
  if(session!==current)throw Error('연결이 바뀌었습니다. 다시 로그인하세요.');
  if(response.status===401){expire();throw Error('Google 연결이 만료되어 다시 로그인이 필요합니다.')}
  if(response.status===403)throw Error('Drive 파일 권한, 다운로드 제한, API 활성화 여부를 확인하세요.');
  if(!response.ok)throw Error('Drive 요청에 실패했습니다. 오류 '+response.status);
  return response
 }
 async function action(fn){
  if(op||busy||writing||oauthBusy)return say('진행 중인 작업을 먼저 마쳐 주세요.');
  if(cmp()&&!fn.allowCompare)return say('개별 영상 탭을 선택하세요.');
  if(!session||Date.now()>session.until){expire();return login(()=>action(fn))}
  stop();op=true;
  const origin=s;
  try{await fn(origin)}catch(error){notice(error.message||'Drive 작업을 마치지 못했습니다.')}finally{op=false}
 }
 async function picker(kind){
  await script('https://apis.google.com/js/api.js',()=>!!window.gapi);
  await new Promise((ok,no)=>{
   const fail=()=>no(Error('Google Picker를 준비하지 못했습니다.'));
   gapi.load('picker',{callback:ok,onerror:fail,timeout:15000,ontimeout:fail})
  });
  const who=requireSession(),p=google.picker;
  return new Promise((ok,no)=>{
   const view=new p.DocsView(p.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false);
   view.setMimeTypes(kind==='video'?'video/mp4,video/quicktime,video/webm,video/x-m4v,video/ogg':'application/json');
   const ui=new p.PickerBuilder().setDeveloperKey(config.apiKey).setAppId(config.projectNumber)
    .setOAuthToken(who.token).setLocale('ko').setOrigin(location.origin).addView(view)
    .setTitle(kind==='video'?'배구 영상 선택':'Volley Lab 분석 기록 선택')
    .setCallback(r=>{
     if(r.action===p.Action.CANCEL)ok(null);
     else if(r.action===p.Action.PICKED)ok(r.docs[0]);
     else if(r.action==='error')no(Error('파일 선택기를 열지 못했습니다. API 키 제한을 확인하세요.'));
    }).build();
   ui.setVisible(true)
  })
 }
 async function openDrive(origin,kind){
  if(!valid(config))return $('hubOpen').onclick();
  notice('Drive 파일 선택기를 준비합니다.');
  const doc=await picker(kind);
  if(!doc)return notice('');
  if(!/^[\w-]+$/.test(doc.id))throw Error('선택한 파일을 확인하세요.');
  const key=doc.resourceKey;
  const opt=key&&/^[\w-]+$/.test(key)?{headers:{'X-Goog-Drive-Resource-Keys':doc.id+'/'+key}}:{};
  const path='/'+encodeURIComponent(doc.id);
  const meta=await (await api(path+'?fields=name,size,mimeType&supportsAllDrives=true',opt)).json();
  if(kind==='record')checkSize(+meta.size);
  if(kind==='video'&&!meta.mimeType.startsWith('video/'))throw Error('동영상을 선택하세요.');
  if(kind==='video'&&+meta.size>180000000&&!confirm('영상을 기기 메모리로 불러옵니다. 긴 영상은 짧게 잘라 사용하는 것이 좋습니다. 계속할까요?'))return notice('');
  notice('선택한 파일을 가져오고 있습니다.');
  const blob=await (await api(path+'?alt=media&supportsAllDrives=true',opt)).blob();
  if(s!==origin||busy||cmp())throw Error('분석 탭이 변경됐습니다. 원래 탭에서 다시 불러오세요.');
  driveChecked=true;status();notice('');
  if(kind==='record'){checkSize(blob.size);restoreRecord(JSON.parse(await blob.text()));return}
  const clip=await openVideo(new File([blob],meta.name,{type:meta.mimeType}));if(clip&&session)vault.bind(clip,doc.id)
 }
 const vault=window.vault=createVault({api,who:()=>session,notice,action,available:()=>!op&&!busy&&!writing});
 $('drive').onclick=$('cloudOpen').onclick=()=>action(a=>openDrive(a,'video'));
 $('cloudLoad').onclick=()=>action(a=>openDrive(a,'record'));
 $('cloudSave').onclick=$('saveNow').onclick=()=>action(a=>vault.save(a));
 async function restoreSettings(){
  status();
  if(published){prepareLogin();return}
  if(!('indexedDB' in window)||!window.crypto?.subtle){
   storageError=true;status();return;
  }
  lock(true);
  try{
   const stored=await deviceSettings.read();
   if(stored){config=stored;saved=true}
  }catch{storageError=true}
  finally{lock(false);status();prepareLogin()}
 }
 restoreSettings();
})();
