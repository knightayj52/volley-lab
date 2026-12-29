'use strict';
// A report contains measurements only. Recording history is a separate opt-in action.
const logFields={
 shoulderRange:['어깨 회전 범위','°'],hipRange:['골반 회전 범위','°'],
 turn:['골반 → 어깨 정점','ms'],link:['어깨 → 팔꿈치 정점','ms'],arm:['팔꿈치 → 손목 정점','ms'],
 separation:['회전 차이 최대','°'],endSep:['타격 시 회전 차이','°'],jump:['릴리스 → 도약','ms'],run:['릴리스 → 출발','ms'],
 relative:['공 정점 대비 도약','ms'],setTime:['릴리스 → 타격','ms'],stepBefore:['직전 보폭','px'],stepLast:['마지막 보폭','px'],
 cadence:['마지막 걸음 시간차','ms'],
 airtime:['체공시간','초'],delay:['정점 대비 타격','ms'],toHit:['도약 → 타격','초'],
 elbow:['타격 팔꿈치','°'],velocity:['평면 공 속도','km/h'],slope:['하향 비행각','°'],
 contact:['네트 위 공 중심','cm'],accuracy:['토스 정확도','%'],flight:['토스 비행시간','초'],gap:['목표 이탈','cm']
};
function singleReport(a){
 const attack=isAttack(a.i),rows=[],tips=[],values={};
 const add=(name,v)=>{if(v!=null&&v!=='—')rows.push([name,String(v)])};
 const metric=(k,v)=>{
  if(v==null||!Number.isFinite(v))return;
  values[k]=+v.toFixed(3);
  const [title,unit]=logFields[k];add(title,values[k]+' '+unit);
 };
 if(attack){
  const review=attackReview(a);
  if(review){
   for(const [label,value] of review.intervals)if(label==='타격 후보 → 착지'&&a.data.auto?.proxy?.shoe||!['체공시간','도약 → 타격 후보','타격 후보 → 착지'].includes(label))add(label,value);
   for(const q of review.rows)tips.push([q.name,q.label,'·',q.check.name,q.check.status,'·',q.basis+'.',q.detail,q.tip].filter(Boolean).join(' '));
  }
  if(a.data.auto?.proxy){
   const {take,land,peak,hit}=a.data.auto.proxy;
   if(a.data.auto.proxy.shoe){
    metric('airtime',sec(a,land)-sec(a,take));
    if(hit!=null)metric('toHit',sec(a,hit)-sec(a,take));
   }
   add(a.data.auto.proxy.shoe?'신발 하단 기준 도약 · 착지 후보':'머리 움직임 기준 상승 · 하강',fmt(sec(a,take))+' ~ '+fmt(sec(a,land)));
   add('머리 정점 추정',fmt(sec(a,peak)));
   if(hit!=null)add('공 방향 변화 기준 타격 후보',fmt(sec(a,hit)));
   tips.push(a.data.auto.proxy.shoe?'신발 윤곽으로 접지 변화를 추정했습니다. 실제 접지와 손의 접촉은 영상에서 확인하세요.':'발목과 팔 추적이 불안정합니다. 위 구간은 실제 체공시간과 다르며 손과 공의 접촉은 미확인입니다.');
  }else if(a.data.auto?.lift)tips.push('발목·골반 기준 도약과 착지 추정. 시간은 영상 기준입니다. '+(a.data.auto.turn?'공의 방향 변화 기준 타격 후보입니다.':'공의 접촉은 미확인입니다.'));
  else if(a.data.auto)tips.push('자동 분석 · 단계와 공 위치는 추정입니다. '+(a.data.auto.near?'공과 손목이 가까운 시점을 타격 후보로 사용했습니다.':'공 접촉 미확인 · 자동 타격 후보는 손목 최고점 기준입니다.'));
  const m=spikeReview.metrics(a),r=strike(a),rpm=spinResult(a);
  if(a.data.auto?.lift){
   add('영상 속 도약 → 타격',showTime(span(a,2,4)));
   add('영상 속 타격 → 착지',showTime(span(a,4,5)));
   tips.push('발목·골반 추정 구간은 실제 체공시간 기록에서 제외합니다.');
  }else{
   metric('airtime',span(a,2,5));metric('toHit',span(a,2,4));add('타격 → 착지',showTime(span(a,4,5)));
  }
  if(m.delay!=null)metric('delay',Math.round(m.delay*1000));
  metric('elbow',parseInt(m.elbow));metric('contact',r.net);metric('velocity',r.kph==null?null:+r.kph.toFixed(1));
  if(r.degrees!=null)metric('slope',+r.degrees.toFixed(1));
  if(r.kph==null)add('화면상 공 속도',r.speed);
  add('도약 후 골반 상승폭',m.rise);add('타격 직전 손목 속도',m.speed);
  if(rpm!=null)add('회전수 · 직접 계수',Math.round(rpm)+' RPM');
  if(a.data.contact&&a.data.contact.f===M(a)[4])tips.push('직접 지정한 접촉점 · '+contactReadout(a).join(' / '));
  const c=Lab.chain(a),t=Lab.timing(a),b=Lab.steps(a);
  metric('turn',c.turn);metric('link',c.link);metric('arm',c.arm);
  if(c.depth){metric('shoulderRange',c.bRange);metric('hipRange',c.hRange);metric('separation',c.max);metric('endSep',c.end)}
  metric('jump',t.jump);metric('run',t.run);metric('relative',t.relative);metric('setTime',t.flight);
  if(b){metric('stepBefore',b[0].px);metric('stepLast',b[1].px);metric('cadence',b[1].ms-b[0].ms)}
  if(c.peaks.length)tips.push('타격 대비 속도 정점 · '+(c.depth?'수평 회전 추정':'화면 기울기')+' / '+
   c.peaks.map(q=>peakNames[q.j]+' '+signedMs(q.ms)).join(' → ')+'. 정점의 시차는 동작 시작 시차와 다릅니다.');
  if(!review)tips.push(...Lab.training(a,c,t,b));
  try{tips.push(...patterns(window.vault?.history()??readLog()))}catch{}
  if(!review&&!a.data.auto?.proxy)tips.push(...armFeedback(a,m,r),r.note);
  if(r.degrees!=null)tips.push('비행각은 수평 기준으로 아래쪽이 양수, 위쪽이 음수입니다.');
 }else{
  const o=flight(a);
  metric('flight',o.T);metric('accuracy',parseFloat(o.score));metric('gap',parseFloat(o.delta));add('이탈 방향',o.dir);
  if(o.total)add('유효 공 좌표',o.n+' / '+o.total+' 프레임');
  if(!o.T)tips.push('릴리스와 공격수가 공을 친 프레임을 먼저 지정하세요.');
  else if(!o.b)tips.push('안테나와 네트 기준점 3개를 표시해 목표 위치를 잡으세요.');
  else if(o.score==null)tips.push('누락과 가림 또는 낮은 일치도가 있어 정확도를 보류했습니다. 검토할 위치로 이동해 공을 확인하세요.');
  else tips.push('유효한 '+o.n+'프레임 중 '+o.ok+'프레임이 기준 포물선에서 공 지름 이내입니다. 처음 황색이 나타나는 장면부터 비교하세요.');
  if(o.dir)tips.push('도착점은 '+o.dir+'입니다. 같은 발 위치와 준비 자세에서 릴리스 방향을 비교하세요.');
 }
 const suspect=ballIssues(a).length;
 if(suspect)tips.push('공 위치 검토가 필요한 지점 또는 구간이 '+suspect+'개 있습니다.');
 tips.push(qualityChecks(a).join(' '));
 const stages=(attack?spike:toss).flatMap(([label],i)=>M(a)[i]==null?[]:[[label,fmt(sec(a,M(a)[i]))]]);
 if(attack){
  const t=Lab.timing(a);
  if(t.release!=null)stages.push(['릴리스',fmt(sec(a,t.release))]);
  if(t.top!=null)stages.push([a.data.apex!=null?'공 정점':'공 정점 추정',fmt(sec(a,t.top))]);
  stages.sort((x,y)=>x[1].localeCompare(y[1]));
 }
 return {name:labels[a.i],rows,tips,values,stages,kind:attack?'spike':'toss'};
}
function tag(name,value,cls=''){
 const el=document.createElement(name);el.textContent=value;el.className=cls;return el;
}
const reportCaution='단일 카메라 추정치 · 카메라 방향, 가림, 촬영 속도에 따라 실제 값과 차이가 있습니다.';
let reportSet=[];
function openReport(){
 if(!ready()||busy)return;
 stop();reportSet=(cmp()?pair():[s]).map(singleReport);
 const root=$('summaryView');root.replaceChildren();
 for(const item of reportSet){
  const grid=tag('div','','reportGrid');
  for(const [k,v] of item.rows)grid.append(tag('span',k),tag('b',v));
  root.append(tag('h3',item.name),grid);
  if(!item.rows.length)root.append(tag('p','동작 시점과 좌표를 추가하면 측정값이 나타납니다.'));
  if(item.stages.length)root.append(tag('p',item.stages.map(([k,v])=>k+' '+v).join(' · '),'note'));
  const list=tag('ul','');
  for(const cue of item.tips)list.append(tag('li',cue));
  root.append(list);
 }
 root.append(tag('p',reportCaution,'note'));
 $('summaryStatus').textContent='선수 '+player()+' · 성장 기록은 이 브라우저에만 남습니다. PDF에는 원본 영상과 계정 정보가 포함되지 않습니다.';
 if(window.vault?.active()){
  $('summaryStatus').textContent='선수 '+player()+' · Drive에 분석을 저장하면 성장 기록에 반영됩니다. 비교 중에는 개별 탭에서 저장하세요.';
  $('addLog').textContent='Drive에 분석 저장';$('addLog').disabled=cmp();
  return $('summarySheet').showModal();
 }
 $('addLog').textContent='성장 기록에 추가';
 $('addLog').disabled=!reportSet.some(item=>Object.keys(item.values).length);
 $('summarySheet').showModal();$('summarySheet').scrollTop=0;
}
$('report').onclick=openReport;
document.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());

const player=()=>[2,3,4].includes(+$('profile').value)?+$('profile').value:1;
const logKey=()=>'volley-lab:progress:'+player();
function patterns(log){
 const pool=log.filter(e=>e.kind==='spike').slice(-8),messages=[];
 for(const [key,before,after,action] of [
  ['turn','어깨 회전 정점이 골반보다 앞섰습니다','골반 회전 정점이 어깨보다 앞섰습니다','같은 촬영 각도에서 몸통 회전과 팔 당김이 이어지는지 보세요.'],
  ['arm','손목 속도 정점이 팔꿈치 신전 정점보다 앞섰습니다','팔꿈치 신전 정점이 손목 속도 정점보다 앞섰습니다','팔 당김부터 타격까지 느리게 세 번 재현하세요.'],
  ['relative','공 정점 전에 도약했습니다','공 정점 뒤에 도약했습니다','높이가 비슷한 토스만 골라 타점도 비교하세요.'],
  ['delay','골반 정점 전에 타격했습니다','골반 정점 뒤에 타격했습니다','도움닫기 시작을 조금씩 바꿔 타점 변화를 보세요.'],
  ['cadence','마지막 걸음에 걸린 시간이 더 짧았습니다','마지막 걸음이 더 오래 걸렸습니다','두 걸음의 리듬을 바닥 표시와 함께 점검하세요.']
 ]){
  const values=pool.map(e=>e.values[key]).filter(Number.isFinite);
  if(values.length<3)continue;
  for(const sign of [-1,1]){
   const count=values.filter(x=>sign*x>35).length;
   if(count>=3&&count/values.length>=.75)
    messages.push('선수 '+player()+' · 최근 유효 기록 '+values.length+'건 중 '+count+'건에서 '+(sign<0?before:after)+'. '+action);
  }
 }
 return messages;
}
function readLog(){
 const entries=JSON.parse(localStorage.getItem(logKey())||'[]');
 if(!Array.isArray(entries)||!entries.every(e=>e&&['spike','toss'].includes(e.kind)&&Number.isFinite(e.when)&&
   Number.isFinite(new Date(e.when).getTime())&&e.values&&Object.entries(e.values).every(([k,n])=>Object.hasOwn(logFields,k)&&Number.isFinite(n))))throw Error();
 return entries;
}
function appendLog(items){
 const added=items.filter(item=>Object.keys(item.values).length).map(({kind,values})=>({kind,when:Date.now(),values}));
 if(!added.length)return 0;
 const log=readLog();
 if(added.length+log.length>300)return -1;
 localStorage.setItem(logKey(),JSON.stringify([...log,...added]));
 return added.length;
}
$('addLog').onclick=()=>{
 if(window.vault?.active()){$('summarySheet').close();return $('saveNow').onclick()}
 try{
  const n=appendLog(reportSet);
  $('summaryStatus').textContent=n<0?'기록이 300개를 넘습니다. 이전 기록을 정리하세요.':n+'건을 저장했습니다. 상단 성장 기록에서 확인하세요.';
  $('addLog').disabled=n>0;
 }catch{$('summaryStatus').textContent='성장 기록을 저장하지 못했습니다. 브라우저 저장 설정을 확인하세요.'}
};
function logDate(t){return new Date(t).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric',year:'numeric'})}
function drawTrend(entries,key){
 const canvas=$('trend'),c=canvas.getContext('2d');
 c.clearRect(0,0,900,240);
 const data=entries.filter(e=>Number.isFinite(e.values[key])).map(e=>e.values[key]);
 const unit=logFields[key][1],count=data.length;
 $('trendSummary').textContent=count?'최근 '+count+'건 · 마지막 '+data.at(-1)+' '+unit:'선택한 지표의 기록이 없습니다.';
 canvas.hidden=!count;if(!count)return;
 const min=Math.min(...data),max=Math.max(...data);
 const prev=count>1?+(data.at(-1)-data.at(-2)).toFixed(3):null;
 if(prev!=null)$('trendSummary').textContent+=' · 직전 대비 '+(prev>0?'+':'')+prev+' '+unit;
 for(let j=0;j<=2;j++){
  const y=182-74*j;
  line(c,{x:124,y},{x:860,y},'#444451',2);
  if(min!==max||j===1)text(c,''+ +(min+(max-min)*j/2).toFixed(3),10,y+8,white,22);
 }
 let last;
 data.forEach((v,i)=>{
  const q={x:124+736*i/Math.max(1,count-1),y:min===max?108:182-148*(v-min)/(max-min)};
  if(last)line(c,last,q,pink,4);dot(c,q,count<40?7:3,blue);last=q;
 });
 text(c,'첫 기록',105,225,white,22);text(c,'저장 순서',445,225,white,20);if(count>1)text(c,'최근',824,225,white,22);
}
function renderHistory(){
 const list=$('logList');list.replaceChildren();
 try{
  const entries=readLog(),key=$('trendField').value;
  const insights=patterns(entries);
  $('patterns').textContent='선수 '+player()+' · 최근 스파이크 8건 중 시차가 35 ms를 넘어 같은 순서로 나타난 경우를 셉니다. '+(insights.join(' ')||'지표별 3건 이상, 75% 이상 반복된 특징이 아직 없습니다.');
  drawTrend(entries,key);
  $('clearHistory').disabled=!entries.length;
  entries.forEach((entry,i)=>{
   const group=tag('div','','logEntry'),head=tag('div','','row');
   const del=tag('button','삭제');
   del.onclick=()=>{
    if(!confirm('이 기기에서 선택한 기록 한 건을 지울까요?'))return;
    try{
     const now=readLog();
     if(JSON.stringify(now[i])!==JSON.stringify(entry)){renderHistory();return}
     now.splice(i,1);localStorage.setItem(logKey(),JSON.stringify(now));renderHistory();
    }catch{$('trendSummary').textContent='삭제하지 못했습니다.'}
   };
   head.append(tag('b',(entry.kind==='spike'?'스파이크':'백토스')+' · '+logDate(entry.when)+' · #'+(i+1)),tag('span','','sp'),del);
   group.append(head,tag('p',Object.entries(entry.values).map(([k,n])=>logFields[k][0]+' '+n+' '+logFields[k][1]).join('  ·  '),'note'));
   list.prepend(group);
  });
  if(!entries.length)list.append(tag('p','영상 분석 후 분석 리포트에서 성장 기록에 추가하세요.','note'));
 }catch{
  $('trend').hidden=true;$('clearHistory').disabled=false;
  $('trendSummary').textContent='저장소 차단 또는 손상된 데이터로 기록을 열 수 없습니다.';
 }
}
for(const [k,[name,unit]] of Object.entries(logFields))$('trendField').add(new Option(name+' ('+unit+')',k));
$('trendField').onchange=renderHistory;
$('diary').onclick=()=>{
 if(window.vault?.active())return $('hubOpen').onclick();
 stop();
 try{
  const recent=readLog().at(-1);
  if(recent)$('trendField').value=Object.keys(recent.values)[0];
 }catch{}
 renderHistory();$('historySheet').showModal();
};
$('guestBackup').onclick=()=>{
 try{
  const entries=readLog().map((v,i)=>({id:'guest_'+player()+'_'+v.when+'_'+i,kind:v.kind,when:v.when,values:v.values}));
  if(!entries.length)return $('trendSummary').textContent='백업할 기록이 없습니다.';
  download(new Blob([JSON.stringify({format:'volley-growth/1',entries})],{type:'application/json'}),'VolleyLab-guest.json');
 }catch{$('trendSummary').textContent='백업할 기록을 확인하세요.'}
};
$('clearHistory').onclick=()=>{
 if(!confirm('선수 '+player()+'의 성장 기록 전체를 삭제할까요? Drive 기록은 유지됩니다.'))return;
 try{localStorage.removeItem(logKey());renderHistory()}catch{$('trendSummary').textContent='삭제하지 못했습니다.'}
};

// Local, offline A4 export. Rasterize Korean glyphs with the browser's system fonts.
function reportPages(items){
 const pages=[];let canvas,c,y;
 const ink='#171927',wine='#922749';
 function page(title){
  canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;
  c=canvas.getContext('2d');c.fillStyle='#ffffff';c.fillRect(0,0,1240,1754);
  c.fillStyle=ink;c.fillRect(0,0,1240,188);c.fillStyle=wine;c.fillRect(0,188,1240,9);
  text(c,'VOLLEY LAB     /     '+logDate(Date.now()),78,62,'#ffc3d9',26);
  text(c,title+'  ·  분석 리포트',76,140,'#ffffff',51);
  text(c,reportCaution,76,1676,'#545660',22);
  text(c,String(pages.length+1).padStart(2,'0'),1120,1676,wine,24);
  pages.push(canvas);y=266;
 }
 for(const item of items){
  page(item.name);
  const header=label=>{if(y>1490)page(item.name);text(c,label,76,y,wine,33);y+=54};
  const paragraph=str=>{
   c.font='500 24px system-ui';c.fillStyle=ink;
   let row='';
   for(const word of str.split(' ')){
    if(row&&c.measureText(row+' '+word).width>1054){
     c.fillText(row,86,y);y+=32;row='';
     if(y>1610){page(item.name);c.font='500 24px system-ui';c.fillStyle=ink}
    }
    row+=(row?' ':'')+word;
   }
   c.fillText(row,86,y);y+=40;
  };
  if(item.rows.length){
   header('측정 요약');
   for(let i=0;i<item.rows.length;i+=2){
    if(y>1550)page(item.name);
    for(const [j,[k,v]] of item.rows.slice(i,i+2).entries()){
     const x=76+j*550;
     c.fillStyle='#f5f2f5';c.fillRect(x,y-28,534,64);
     c.fillStyle='#4f5163';c.font='600 24px system-ui';c.fillText(k,x+17,y+17,245);c.font='700 26px system-ui';c.textAlign='right';c.fillStyle=ink;
     c.fillText(v,x+515,y+17,242);c.textAlign='left';
    }
    y+=71;
   }
   y+=23;
  }
  if(item.stages.length){header('동작 시점');paragraph(item.stages.map(([k,v])=>k+' '+v).join('   /   '));y+=15}
  header('연습할 때 확인할 점');
  for(const tip of item.tips){if(y>1575)page(item.name);paragraph('• '+tip)}
 }
 return pages;
}
function makePdf(pages){
 const chunks=[],offsets=[0],enc=new TextEncoder();let length=0;
 const push=value=>{const buf=typeof value==='string'?enc.encode(value):value;chunks.push(buf);length+=buf.length};
 const start=i=>{offsets[i]=length;push(i+' 0 obj\n')};
 push('%PDF-1.4\n');start(1);push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
 start(2);push('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj\n');
 pages.forEach((canvas,i)=>{
  const data=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.94).split(',')[1]),c=>c.charCodeAt(0));
  const id=3+i*3,paint='q 595 0 0 842 0 0 cm /Img Do Q\n';
  start(id);push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Img '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>\nendobj\n');
  start(id+1);push('<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+data.length+' >>\nstream\n');
  push(data);push('\nendstream\nendobj\n');start(id+2);push('<< /Length '+paint.length+' >>\nstream\n'+paint+'endstream\nendobj\n');
 });
 const xref=length;
 push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const off of offsets.slice(1))push(String(off).padStart(10,'0')+' 00000 n \n');
 push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
$('exportPdf').onclick=()=>{
 try{
  const blob=makePdf(reportPages(reportSet));
  download(blob,'VolleyLab-'+labels[idx]+'-report.pdf');
  $('summaryStatus').textContent='PDF를 생성했습니다. 브라우저의 다운로드 목록을 확인하세요.';
 }catch{$('summaryStatus').textContent='PDF를 만들지 못했습니다. 메모리를 확인한 뒤 다시 시도하세요.'}
};
