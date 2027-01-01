'use strict';
(()=>{
 const dialog=$('filmDialog'),player=$('filmPlayer'),save=$('saveFilm'),share=$('shareFilm'),state=$('filmState'),bar=$('filmProgress');
 const width=720,height=1200;
 let working=false,abort=false,url,file;
 function release(){
  player.pause();player.removeAttribute('src');player.load();
  if(url)URL.revokeObjectURL(url);
  url=file=null;save.removeAttribute('href');
 }
 $('closeFilm').onclick=()=>{if(working){abort=true;state.textContent='취소 중…'}else dialog.close()};
 dialog.oncancel=e=>{if(working){e.preventDefault();$('closeFilm').click()}};
 dialog.onclose=release;
 share.onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')state.textContent='공유가 제한되어 있습니다. MP4 다운로드를 이용하세요.'}};
 $('openToss').onclick=()=>{if(!busy){quickAnalyze.expert();tab(0)}};
 $('filmFocus').onclick=()=>{
  if(busy||!s.n||cmp())return;
  stop();
  Replay.pick(s,Replay.selected(s)==null?s.f:null);
  window.filmUI();
 };
 window.filmUI=()=>{
  const single=!cmp()&&!!s.n,has=single&&(M(s).some(Number.isInteger)||Object.keys(s.data.points).length>0);
  document.body.classList.toggle('hasTrace',!!has);
  $('scanToss').disabled=!s.n;
  $('pixelTarget').disabled=!s.n||!!basis(s);
  $('pixelTarget').textContent=goalClip===s?'목표 지정 취소':s.data.goal?'화면 목표점 변경':'화면 목표점 지정';
  $('applyNet').hidden=!s.netCandidate;
  $('tossStatus').textContent=(s.issue||s.tossNote||'영상을 연 뒤 세터와 공 추적을 누르세요.')+' '+(basis(s)?'기준점 세 곳과 단계별 후보를 확인하세요.':s.netCandidate?'안테나 후보를 찾았습니다. 확인 후 적용하세요.':'안테나가 안 보이면 원하는 타점을 지정해 화면 오차(px)를 확인하세요. 미터 거리와 정확도에는 기준점 세 곳이 필요합니다.');
  const tips=$('tossTips');
  if((idx===0||idx===1)&&has){
   const key=JSON.stringify([M(s),M(s).map(f=>f==null?null:P(s,f)),s.data.fps]);
   if(tips.renderKey!==key){
    tips.renderKey=key;tips.replaceChildren();
    for(const q of tossRows(s).filter(row=>row.f!=null)){
     const button=document.createElement('button'),line=document.createElement('p');
     button.textContent=q.name+' · '+sec(s,q.f).toFixed(2)+'초';
     button.onclick=()=>{if(!busy){stop();seek(q.f)}};
     line.className='note';line.textContent=q.detail+' '+q.tip;
     tips.append(button,line);
    }
   }
  }else if(tips.renderKey){tips.renderKey=null;tips.replaceChildren()}
  $('movieTools').hidden=!has;
  $('openToss').hidden=!quickAnalyze.simple();
  $('tossHelp').hidden=idx!==0&&idx!==1;
  const choose=has&&isAttack(s.i),pin=choose?Replay.selected(s):null;
  $('filmFocus').hidden=!choose;
  $('filmFocus').textContent=pin==null?'현재 장면을 해설 중심으로 선택':'선택 해제 · 자동으로 돌아가기';
  const missing=choose&&M(s)[4]==null&&s.data.auto?.proxy?.hit==null;
  const bodyOnly=missing&&(M(s)[2]!=null&&M(s)[5]!=null||s.data.auto?.proxy);
  const desc=pin==null&&bodyOnly?'접촉 미확인 · 도약과 착지, 보이는 팔 동작을 느린 화면과 정지 해설로 보여드려요.':pin!=null?'직접 선택한 '+sec(s,pin).toFixed(2)+'초 전후를 느리게 보여드려요.':
   missing&&s.v.duration<=12?'타격 미확인 · 영상 전체를 0.25배속으로 다시 보여드려요.':
   missing?'타격 미확인 · 주요 구간을 느리게 보여드려요. 원하는 장면에서 아래 버튼으로 바꿀 수 있어요.':
   '일반 재생 → 0.25배속과 정지 해설 · 12초 초과 영상은 주요 구간만 저장합니다.';
  $('filmHint').textContent=desc+' (무음)';
 };
 // One silent AVC track. Each sample carries its own duration so annotated
 // stills do not require duplicating the same high-resolution bitmap.
 function pack(samples,avcc){
  const bytes=(...x)=>new Uint8Array(x),word=n=>bytes(n>>8,n),int=n=>bytes(n>>>24,n>>>16,n>>>8,n);
  const str=s=>new TextEncoder().encode(s),zero=n=>new Uint8Array(n);
  function box(tag,...items){
   const size=items.reduce((n,v)=>n+v.length,8),a=new Uint8Array(size);
   a.set(int(size));a.set(str(tag),4);let start=8;
   for(const q of items){a.set(q,start);start+=q.length}return a;
  }
  const full=(tag,...p)=>box(tag,int(0),...p);
  const ftyp=box('ftyp',str('isom'),int(512),str('isomiso2avc1mp41'));
  const matrix=[65536,0,0,0,65536,0,0,0,1073741824].map(int);
  const duration=samples.reduce((n,q)=>n+q.ms,0),clock=[zero(8),int(1000),int(duration)];
  const mvhd=full('mvhd',...clock,int(65536),word(256),zero(10),...matrix,zero(24),int(2));
  const tkhd=box('tkhd',int(7),zero(8),int(1),int(0),int(duration),zero(16),...matrix,int(width*65536),int(height*65536));
  const mdhd=full('mdhd',...clock,word(0x55c4),word(0));
  const hdlr=full('hdlr',int(0),str('vide'),zero(12),str('Volley Lab\0'));
  const dinf=box('dinf',full('dref',int(1),box('url ',int(1))));
  const avc1=box('avc1',zero(6),word(1),zero(16),word(width),word(height),int(0x480000),int(0x480000),int(0),word(1),zero(32),word(24),word(65535),box('avcC',avcc));
  const keys=samples.flatMap((q,i)=>q.key?[int(i+1)]:[]);
  const stbl=box('stbl',full('stsd',int(1),avc1),
   full('stts',int(samples.length),...samples.flatMap(q=>[int(1),int(q.ms)])),
   full('stss',int(keys.length),...keys),full('stsc',int(1),int(1),int(samples.length),int(1)),
   full('stsz',int(0),int(samples.length),...samples.map(q=>int(q.data.length))),
   full('stco',int(1),int(ftyp.length+8)));
  const minf=box('minf',box('vmhd',int(1),zero(8)),dinf,stbl);
  const moov=box('moov',mvhd,box('trak',tkhd,box('mdia',mdhd,hdlr,minf)));
  const data=samples.map(q=>q.data);
  return new Blob([ftyp,int(data.reduce((n,q)=>n+q.length,8)),str('mdat'),...data,moov],{type:'video/mp4'});
 }
 function tossRows(a){
  const m=M(a),[step,load,start,back,end]=m;
  const span=(l,r)=>l!=null&&r!=null&&r>l?(sec(a,r)-sec(a,l)).toFixed(2)+'초':null;
  const width=f=>{const p=P(a,f);return trusted(p[12])&&trusted(p[13])?Math.round(Math.abs(p[12].x-p[13].x)):null};
  const rows=toss.map(([name,,tip],i)=>({name,tip,f:m[i],detail:'장면별 연습 포인트',basis:'영상 기준 추정'}));
  const put=(i,detail,tip)=>Object.assign(rows[i],{detail,tip});
  if(span(step,load)&&width(step)!=null&&width(load)!=null)
   put(0,'준비까지 '+span(step,load)+' 동안 발목 가로 간격이 '+width(step)+' → '+width(load)+'px로 바뀌었습니다.',width(step)>width(load)?'두 발을 모은 뒤 몸이 공 아래에서 멈추는지 확인하세요.':'마지막 이동 후 양발이 공 아래를 받치는지 확인하세요.');
  if(span(load,start)){
   const h=hip(P(a,load)),k=hip(P(a,start));
   if(trusted(h)&&trusted(k))put(1,'릴리스까지 '+span(load,start)+' 동안 골반이 화면에서 '+(h.y>k.y?'위로 ':'아래로 ')+Math.abs(Math.round(h.y-k.y))+'px 이동했습니다.',h.y>k.y?'골반이 올라가는 흐름과 손을 펴는 동작이 이어지는지 비교하세요.':'공을 보낼 때 다리 펴기가 늦지 않는지 확인하세요.');
  }
  if(span(start,end)){
   const ball=P(a,start)[0],h=hip(P(a,start));
   if(ball&&trusted(h)){
    const dx=Math.round(ball.x-h.x);
    put(2,'릴리스 때 공 중심은 골반 중점에서 가로로 '+Math.abs(dx)+'px 떨어져 있습니다.','다음 시도에서도 이 간격과 공이 떠나는 방향을 함께 비교하세요.');
   }
   put(4,'릴리스부터 공격 후보까지 '+span(start,end)+'입니다.','같은 높이의 토스에서 공격자의 도움닫기 시작 시점을 비교하세요.');
  }
  if(span(start,back)){
   const h=hip(P(a,start)),k=hip(P(a,back));
   if(trusted(h)&&trusted(k))put(3,'릴리스 후 '+span(start,back)+' 동안 골반이 화면 '+(k.x>h.x?'오른쪽':'왼쪽')+'으로 '+Math.abs(Math.round(k.x-h.x))+'px 이동했습니다.','다음 수비를 위한 첫발인지 몸이 쏠린 것인지 확인하세요.');
  }
  return rows;
 }
 function plan(a){
  const attack=isAttack(a.i),pin=attack?Replay.selected(a):null;
  const review=attack&&pin==null&&typeof attackReview==='function'?attackReview(a):null;
  const partial=attack&&(pin!=null||!review&&M(a)[4]==null&&a.data.auto?.proxy?.hit==null);
  const focus=partial?Replay.focus(a):null;
  const rows=partial?Replay.describe(a,focus):review?.rows||(!attack?tossRows(a):spike.map(([name,,tip],i)=>({name,tip,f:M(a)[i],detail:'장면별 연습 포인트',basis:'지정 시점'})));
  if(review&&!review.cues&&review.frames[3]==null&&review.frames[4]!=null&&rows[3].f!=null){
   rows[3]={...rows[3],f:Math.floor((rows[3].f+review.frames[4])/2),basis:'확인 구간 중간 프레임 · 팔 당기기 시점 미확인'};
  }
  const t=f=>sec(a,f),anchors=rows.filter(q=>q.f!=null).sort((x,y)=>x.f-y.f);
  const all=Object.keys(a.data.points).map(Number).sort((x,y)=>x-y);
  const center=focus?.f??review?.target??review?.frames[4]??M(a)[attack?4:2]??anchors[0]?.f??all[0]??a.f;
  const start=Math.max(0,Math.min(t(center)-1.6,t(anchors[0]?.f??center)-.35));
  const tail=review&&review.frames[4]!=null?Precision.pathOf(a).filter(p=>p.f>=center&&t(p.f)<=t(center)+3).at(-1)?.f:null;
  const end=Math.min(a.v.duration,Math.max(t(center)+1,t(anchors.at(-1)?.f??center)+.5,tail!=null?t(tail)+.18:0));
  const entire=partial&&pin==null&&a.v.duration<=12;
  const left=entire?0:partial&&pin==null?Math.max(0,Math.min(t(center)-4,a.v.duration-8)):Math.max(start,t(center)-5);
  const right=entire?a.v.duration:partial&&pin==null?Math.min(a.v.duration,left+8):Math.min(end,t(center)+5);
  const sequence=[];
  function segment(lo,hi,slow){
   const first=frame(a,lo),last=frame(a,hi);
   for(let f=first;f<=last;f++){
    const duration=(f<a.n-1?t(f+1):a.v.duration)-t(f);
    const row=anchors.findLast(q=>q.f<=f);
    sequence.push({f,ms:Math.max(1,Math.round(duration*(slow?4000:1000))),row:slow?row:null,slow});
    if(slow)for(const q of anchors.filter(q=>q.f===f))sequence.push({f,ms:review?.cues?(q.f===center?2250:1800):review?4800:q.tip?3600:2550,row:q,slow,hold:true});
   }
  }
  segment(a.v.duration<=12?0:left,a.v.duration<=12?a.v.duration:right,false);
  segment(left,right,true);
  if(review&&review.frames[4]!=null){
   const f=review.frames[4];
   if(P(a,f)[0]&&[1,2,3].some(d=>P(a,f+d)[0])&&[1,2,3].some(d=>P(a,f-d)[0]))
    sequence.push({f,ms:review?.cues?1350:4200,wide:true,hold:true});
   const t0=t(f);
   segment(Math.max(left,t0-.66),Math.min(right,Math.max(t0+.55,tail!=null?t(tail)+.15:0)),false);
  }
  if(!focus?.unknown)sequence.push({f:review?review.rows[lesson(a,review).focus].f:center,ms:review?.cues?2950:review?5500:3400,summary:true,row:partial?anchors.at(-1):null});
  if(sequence.length>4000)throw Error('long');
  const spanText=(i,j)=>span(a,i,j)?span(a,i,j).toFixed(2)+'초':'—';
  const o=attack?null:flight(a);
  const balls=partial?Precision.pathOf(a):[];
  const metrics=partial?[['원본 구간',(right-left).toFixed(2)+'초'],['공 경로',balls.length?balls.length+'장':'미확인'],[pin!=null?'선택 장면':'타격 접촉',pin!=null?t(pin).toFixed(2)+'초':'미확인']]:review?.intervals.slice(-3)??(attack?[['전체 체공',spanText(2,5)],['도약 → 타격',spanText(2,4)],['타격 → 착지',spanText(4,5)]]:
   [['정확도',o.score||'—'],['비행시간',o.T?o.T.toFixed(2)+'초':'—'],['목표 이탈',o.delta||'—']]);
  // Stable crop keeps the ball, net and feet in view through a pose dropout.
  let crop;
  if(partial&&a.data.auto){
   const pts=balls.slice();
   for(let f=frame(a,left);f<=frame(a,right);f++){
    const p=P(a,f);
    for(const j of [1,6,7,12,13])if(p[j])pts.push(p[j]);
   }
   const w=a.v.videoWidth,h=a.v.videoHeight;
   const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
   const l=Math.min(...xs),r=Math.max(...xs),u=Math.min(...ys),d=Math.max(...ys);
   if(pts.length){
    const scale=Math.min(.86*960/Math.max(1,r-l),.83*900/Math.max(1,d-u));
    crop={x:(l+r)/2,y:(u+d)/2,z:clamp(scale/Math.min(960/w,900/h),1,2.45)};
   }
  }
  if(review?.cues){
   // One camera for the action. Avoid punching in and out when a wrist,
   // a ball or one foot leaves the track. Show the entire arc separately.
   const pts=[],r=a.data.auto.scale,v=a.v;
   const first=review.frames[0]??frame(a,Math.max(0,t(review.frames[2])-.65));
   const last=frame(a,Math.min(a.v.duration,t(review.frames[5])+.25));
   for(let f=first;f<=last;f++){
    const p=P(a,f);
    if(!p[1]&&!hip(p))continue;
    for(const j of [1,2,3,4,5,6,7,8,9,12,13,14,15])if(p[j]&&!p[j].h)pts.push(p[j]);
   }
   // Include the incoming ball and its visible exit, even on a partial path.
   // A very high toss is shown separately in the wide shot.
   for(let f=first;f<=last;f++){
    const b=P(a,f)[0],dt=t(f)-t(center);
    if(b&&dt>=-.32&&dt<=.26)pts.push(b);
   }
   if(pts.length){
    const x=pts.map(p=>p.x),y=pts.map(p=>p.y);
    const l=Math.min(...x)-r,h=Math.max(...x)+r,u=Math.min(...y)-r,d=Math.max(...y)+.8*r;
    const z=Math.min(960/(h-l),900/(d-u))/Math.min(960/v.videoWidth,900/v.videoHeight);
    crop={x:(l+h)/2,y:(u+d)/2,z:clamp(z,1,4)};
   }
  }
  let detail;
  if(review?.cues&&review.hasHit&&crop){
   const r=a.data.auto.scale,pts=[];
   for(let f=frame(a,Math.max(0,t(center)-.13));f<=frame(a,t(center)+.13);f++){
    const p=P(a,f);
    for(const id of [0,1,2,3,4,5,6,7,8,9])if(p[id])pts.push(p[id]);
   }
   if(pts.length>3){
    const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
    const fit=Math.min(960/a.v.videoWidth,900/a.v.videoHeight);
    detail={x:x+w/2,y:y+h/2,z:clamp(Math.min(960/(w+2*r),900/(h+2*r))/fit,1,5)};
   }
  }
  return {sequence,metrics,attack,review,o,anchors,focus,crop,detail,lesson:review&&lesson(a,review)};
 }
 function paint(c,a,book,item,ratio,source){
  const accent='#ff97b4',ice='#78e4d1',muted='#bebfce',white='#fffafc';
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function label(msg,x,y,size,color=white,weight=650,max=660){
   c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=color;c.fillText(msg,x,y,max);
  }
  function wrap(msg,y,size,color,lines){
   c.font='550 '+size+'px system-ui,sans-serif';
   let line='',count=0;
   for(const part of msg.split(' ')){
    const next=(line+' '+part).trim();
    if(c.measureText(next).width>644&&line){
     label(line,34,y,size,color,550);line=part;y+=size+8;
     if(++count===lines)return;
    }else line=next;
   }
   if(line)label(line,34,y,size,color,550);
  }
  const {attack,metrics,review,o}=book,{row,f,slow,hold,summary}=item;
  rect(0,0,width,height,'#0e0f16');rect(26,26,6,33,accent);
  label(attack?'스파이크 분석':'토스 분석',48,55,30);
  label('VOLLEY LAB   /   '+document.querySelector('.ver').textContent,460,53,20,accent,800,232);
  const h=review||book.crop?630:504,bottom=80+h;
  zoom=!!(attack&&(slow||summary)&&cameraCenter(a));
  if(book.focus){
   a.replayCrop=book.crop;
   zoom=!!(slow||summary)&&!!book.crop;
  }
  if(review?.cues){
   zoom=!!(slow||summary)&&!!book.crop&&!item.wide;
   const close=book.detail&&hold&&f===review.frames[4]&&!item.wide;
   a.replayCrop=zoom?(close?book.detail:book.crop):null;
  }
  if(C.width!==960||C.height!==h/7*10){C.width=960;C.height=h/7*10;}
  ctx.fillStyle='#06070a';ctx.fillRect(0,0,C.width,C.height);
  view(a,0,960,true,review?(summary?book.lesson.focus:row?review.rows.findIndex(q=>q.name===row.name):-1):null,item.wide||!!(book.focus&&(hold||summary)),source);
  c.drawImage(C,24,80,672,h);
  rect(24,bottom,672,5,'#392431');rect(24,bottom,672*ratio,5,accent);
  label(fmt(sec(a,f))+'   /   F'+(f+1),28,bottom+37,22,muted);
  label(summary?'분석 요약':hold?'정지 해설':slow?'0.25×   느린 화면':'1×   전체 흐름',510,bottom+37,22,accent,700,180);
  if(book.focus){
   const after=row&&sec(a,f)-sec(a,row.f)>.16&&row===book.anchors.at(-1);
   const y=bottom+88;
   const title=after?'이후 동작':row?row.name:slow?'느린 화면으로 다시 보기':'전체 동작';
   label(title,32,y,31,white);
   if(row&&!after)label('원본 '+sec(a,row.f).toFixed(2)+'초',465,y,24,ice,650,220);
   const note=after?'발이 바닥에 닿는 순간부터 몸의 균형을 되찾는 과정까지 확인하세요.':
    row?row.detail+' '+row.tip:a.data.auto?.bend!=null?'노란 선은 내려오는 공, 분홍 선은 방향이 바뀐 뒤의 경로예요. 끊긴 부분은 추적하지 못했어요.':
    '타격 시점을 확정하지 못했어요. 화면에서 손과 공이 가까워지는 순간을 확인해 보세요.';
   wrap(note,y+48,26,muted,4);
   metrics.forEach(([k,v],i)=>{
    const x=24+226*i;rect(x,977,218,98,'#21212e');
    label(k,x+13,1010,20,muted,600,192);label(v,x+13,1054,28,ice,700,192);
   });
   label('점선은 추정 위치입니다. 공 방향 변화와 실제 손 접촉은 다를 수 있어요.',28,1122,20,muted);
   label('단일 카메라 기반 추정치   /   시간은 원본 기준',28,1166,22,accent);
   return;
  }
  if(review?.cues){
   const index=summary?book.lesson.focus:row?review.rows.indexOf(row):-1;
   const [,,take,,contact,land]=review.frames,hit=review.target??contact;
   const labels=[review.floor?'상승':'도약',review.hitTitle||'타격 후보',review.floor?'하강':'착지'];
   [take,hit,land].forEach((v,i)=>{
    const x=24+i*226,on=f===v||!summary&&f>v&&f<([hit,land,land+a.data.fps*.32][i]);
    rect(x,762,218,52,on?'#812847':'#232430');
    label(labels[i],x+10,795,20,on?white:muted,650,93);
    label(i===1&&review.hitTitle==='공중 구간'?'미확인':sec(a,v).toFixed(2)+'초',x+108,796,24,on?white:ice,800,100);
   });
   const title=item.wide?'공 궤적':summary?'다음 연습 · '+review.rows[index].name:index>=0?'0'+(index+1)+'  '+review.rows[index].name:'이번 공격';
   const cue=item.wide?['노랑은 타격 전, 분홍은 타격 후','점선은 추정 구간이에요.','공이 꺾이는 장면과 손을 뻗은 장면을 비교해 보세요.']:index>=0?review.cues[index]:book.lesson.cue;
   label(title,28,852,26,accent,800,206);
   label(cue[0],243,852,29,white,750,445);
   label((index>=0&&!item.wide?review.rows[index].level+' · ':'')+cue[1],28,891,25,muted,550,660);
   rect(24,909,672,92,'#301a29');
   wrap(cue[2],941,26,white,2);
   label('골반 높이 변화',28,1030,18,ice);
   label(review.intervals[0].join(' ')+'   /   '+(review.hasHit&&!review.slow?'도약 → 후보 '+(sec(a,hit)-sec(a,take)).toFixed(2)+'초':review.evidence),198,1030,18,white,650,488);
   if(attackChart(a,review.frames,review))c.drawImage(G,25,1037,670,125);
   else label('골반 추적이 끊겨 그래프를 생략했어요.',35,1106,23,muted);
   label(index===4&&review.contactRange?'단일 카메라 추정 · '+review.contactRange:'단일 카메라 추정 · 점선은 가림 추정 · 손과 공의 접촉은 미확인',28,1184,19,muted,550,662);
   return;
  }
  if(review){
   if(item.wide){
    label('공의 궤적  /  타격 전후',36,795,29,accent);
    label('토스',36,861,38,'#ffdb50');label('→',150,861,36,white);label('타격 후',222,861,38,'#ff789d');
    wrap('노란 선이 분홍 선으로 바뀌는 곳이 타격 후보예요.',920,28,muted,2);
    rect(24,987,672,142,'#301a29');
    wrap('공이 내려온 길과 타격 후 날아간 방향을 한 화면에서 비교해 보세요.',1034,30,white,3);
    label('단일 카메라 추정치   ·   점선은 가림 또는 짧은 추적 공백',30,1170,21,muted);
    return;
   }
   const {positive,focus,cue}=book.lesson;
   const i=row?review.rows.findIndex(q=>q.name===row.name):-1;
   const [title,fact,tip]=i>=0?courtCue(a,review,i):cue;
   const heading=summary?'다음 연습  /  '+review.rows[focus].name:i>=0?'0'+(i+1)+'   '+row.name:slow?'느린 화면으로 확인하세요':'이번 공격에서 볼 점';
   label(heading,36,795,29,accent);
   const measure=stageEvidence(a,review,summary?focus:i);
   if(measure)label(measure,310,795,25,ice,700,379);
   wrap(title,854,38,white,2);
   wrap(summary&&positive&&positive[0]!==title?'유지할 점  ·  '+positive[0]:fact,920,28,muted,2);
   rect(24,987,672,142,'#301a29');
   wrap(tip,1034,30,white,3);
   label('단일 카메라 추정치   ·   점선은 가림 추정   ·   시간은 원본 기준',30,1170,21,muted);
   return;
  }else{
  const stage=row?row.name+'  ·  '+(row.check?.status??row.basis):summary?'핵심 기록':slow?'동작 준비':'동작 흐름';
  label(stage,32,668,30,white,750);
  const first=review?.checks.find(q=>q.tip);
  const note=attack?(a.data.auto?.proxy?'가림으로 머리 움직임을 추적했습니다. 상승·하강 구간은 실제 체공시간과 다를 수 있습니다.':'파란색은 관절과 골반 경로, 분홍색은 타격 손목 경로입니다.'):
   (o.ideal?'안테나 안쪽 0.5m, 네트 위 0.7m 기준 · 초록은 오차 21cm 이내, 노랑은 초과입니다.':'기준점이나 공 좌표가 부족해 기준 궤적 판정을 보류합니다.');
  wrap(row?[row.detail,row.tip].filter(Boolean).join(' '):summary&&first?[first.detail,first.tip].join(' '):note,706,23,muted,4);
  if(!attack&&o.dir)label('목표 이탈  '+o.dir,32,827,20,accent);
  else if(!attack&&o.ideal&&o.total!==o.n)label('공 추적 '+o.n+' / '+o.total+'프레임 · 정확도 보류',32,827,19,accent);
  else if(row)label(row.basis,32,827,19,accent);
  else if(a.data.track)label('민트 · 유니폼 경로   /   점선 · 가림 추정',32,827,19,ice);
  else if(review)label('영상 측정 가능 항목   '+review.checks.filter(q=>q.tip).length+' / 6',32,827,19,ice);
  }
  metrics.forEach(([k,v],i)=>{
   const x=24+226*i;rect(x,847,218,94,'#21212e');
   label(k,x+13,879,19,muted,600,192);label(v,x+13,923,30,ice);
  });
  if(!review||!attackChart(a,review.frames))graph();
  label($('graphHead').textContent,27,981,22);
  label($('graphUnit').textContent,332,981,17,muted,500,360);
  c.drawImage(G,22,992,676,135);
  label(attack?(review?(a.data.auto?.proxy?.shoe?'신발 기준 추정 · 실제 접촉 시점과 다를 수 있습니다.':a.data.auto?.proxy?'머리 움직임 기준 · 실제 체공시간과 다를 수 있습니다.':'도약부터 착지까지 · 원본 시간 기준'):'파랑 · 관절과 골반    분홍 · 손목    점선 · 추정 또는 가림'):o.ideal?'흰 점선 · 기준 포물선    공 지름 21cm 기준':'공의 화면 높이 변화 · 미터 기준 정확도 보류',26,1145,18,muted);
  label('단일 카메라 추정치   /   빈 구간은 측정 불가',26,1180,19,accent);
 }
 async function render(a){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d',{alpha:false});
  const config={codec:'avc1.42001f',width,height,bitrate:7500000,framerate:30,latencyMode:'quality',avc:{format:'avc'}};
  if(!window.VideoEncoder||!window.VideoFrame||!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('codec');
  const book=plan(a),samples=[],timing=new Map();
  let avcc,error,total=0,size=0;
  const encoder=new VideoEncoder({
   output(chunk,meta){
    if(meta?.decoderConfig?.description)avcc=new Uint8Array(meta.decoderConfig.description).slice();
    // Some WebKit encoders round presentation times down by a microsecond.
    const stamp=Math.round(chunk.timestamp/1000)*1000;
    if(stamp!==total*1000||!timing.has(stamp)){error=Error('order');return}
    const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
    const ms=timing.get(stamp);total+=ms;size+=chunk.byteLength;
    samples.push({ms,key:chunk.type==='key',data});
   },error:e=>{error=e}
  });
  function check(){if(abort)throw Error('cancel');if(error)throw error;if(size>120000000)throw Error('long')}
  const sleep=()=>new Promise(r=>setTimeout(r,10));
  let source;
  try{
   encoder.configure(config);
   source=await FilmSource.open(a,$('stage'),check);
   let pts=0;
   for(const [i,item] of book.sequence.entries()){
    check();
    if(i%5===0){
     bar.value=i/book.sequence.length;
     state.textContent='기기에서 만드는 중 · '+Math.floor(bar.value*100)+'%  화면을 열어 두세요.';
     await sleep();
    }
    const pixels=await source.get(item.f);check();
    a.f=item.f;
    paint(c,a,book,item,(i+1)/book.sequence.length,pixels);
    const picture=new VideoFrame(canvas,{timestamp:pts*1000,duration:item.ms*1000});
    timing.set(pts*1000,item.ms);pts+=item.ms;
    // Independent pictures prevent residual blocks from the preceding pose on WebKit.
    try{encoder.encode(picture,{keyFrame:true})}finally{picture.close()}
    if(encoder.encodeQueueSize>8){await encoder.flush();check()}
   }
   await encoder.flush();check();
   if(!avcc||samples.length!==book.sequence.length||total!==pts)throw Error('encode');
   return pack(samples,avcc);
  }finally{source?.close();if(encoder.state!=='closed')encoder.close()}
 }
 $('makeFilm').onclick=async()=>{
  if(working||busy||cmp()||!s.n||rec?.state==='recording')return;
  stop();busy=working=true;abort=false;
  const a=s,oldZoom=zoom,oldOverlay=showOverlays;
  showOverlays=true;
  player.hidden=save.hidden=share.hidden=true;bar.hidden=false;bar.value=0;
  $('closeFilm').textContent='취소';state.textContent='분석 영상을 준비합니다.';
  $('stage').scrollIntoView({block:'center',behavior:'instant'});dialog.showModal();
  try{
   const blob=await render({...a});
   url=URL.createObjectURL(blob);player.src=save.href=url;player.hidden=save.hidden=false;
   save.download='Volley-Lab-'+(isAttack(idx)?'Spike':'Toss')+'-'+Date.now()+'.mp4';
   file=new File([blob],save.download,{type:'video/mp4'});
   share.hidden=!(navigator.share&&navigator.canShare?.({files:[file]}));
   state.textContent='완료 · '+(blob.size/1e6).toFixed(1)+' MB · '+(share.hidden?'MP4 다운로드를 눌러 저장하세요.':'다운로드하거나 공유 메뉴에서 저장하세요.');
  }catch(e){

   if(abort)dialog.close();
   else state.textContent=e.message==='sync'||e.message==='seek'?'원본 영상과 관절선의 시점이 맞지 않아 저장을 멈췄어요. 분석 결과는 그대로입니다. 화면을 열어 두고 다시 만들어 주세요.':e.message==='codec'?'이 브라우저에서 MP4 인코딩을 지원하지 않습니다. 전문가 모드의 화면 녹화를 이용해 보세요.':e.message==='long'?'영상이 너무 큽니다. 짧은 구간으로 다시 시도하세요.':'영상 제작에 실패했습니다. 분석 결과는 유지됩니다. 다시 시도해 주세요.';
  }finally{
   bar.hidden=true;$('closeFilm').textContent='닫기';
   zoom=oldZoom;showOverlays=oldOverlay;
   busy=working=false;refresh();
  }
 };
 window.filmUI();
})();
