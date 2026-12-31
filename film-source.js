'use strict';
// Keep export decoding independent of the paused analysis player. For ordinary
// AVC MP4/MOV, map decode-order samples to the same presentation timeline as
// the analysis. Other formats and transformed tracks use the browser renderer.
const FilmSource=(()=>{
 function table(a,{d,st,track,boxes,str,times}){
  if(times.length!==a.n||times.length>300000||!a.pts)return;
  const tk=track.tkhd[0][0],matrix=tk+(d.getUint8(tk)?52:40);
  if([65536,0,0,0,65536,0].some((v,i)=>d.getInt32(matrix+4*i)!==v))return;
  const [desc,end]=st.stsd[0],entry=desc+8;
  if(d.getUint32(desc+4)!==1||str(d,entry+4)!=='avc1')return;
  const [l,r]=boxes(entry+86,end).avcC[0];
  const codec='avc1.'+[1,2,3].map(i=>d.getUint8(l+i).toString(16).padStart(2,'0')).join('');
  const config={codec,description:d.buffer.slice(l,r),optimizeForLatency:true};
  const order=times.map((_,i)=>i).sort((u,v)=>times[u]-times[v]);
  const origin=times[order[0]],rank=new Uint32Array(a.n);
  for(const [f,i] of order.entries()){
   if(Math.abs(times[i]-origin-a.pts[f])>.000001||f&&times[i]===times[order[f-1]])return;
   rank[i]=f;
  }
  function rows(name,n){
   const [start,end]=st[name][0],count=d.getUint32(start+4);
   if(!count||count>a.n||start+8+count*n>end)throw Error('table');
   return Array.from({length:count},(_,i)=>start+8+n*i);
  }
  const key=st.stss?new Set(rows('stss',4).map(j=>d.getUint32(j)-1)):null;
  const map=rows('stsc',12),chunks=st.co64?rows('co64',8):rows('stco',4);
  const [sizes,last]=st.stsz[0],fixed=d.getUint32(sizes+4);
  if(d.getUint32(sizes+8)!==a.n||(!fixed&&sizes+12+a.n*4>last))return;
  const samples=[];
  let k=0,sync=-1;
  for(const [c,pos] of chunks.entries()){
   while(k+1<map.length&&d.getUint32(map[k+1])<=c+1)k++;
   let offset=st.co64?Number(d.getBigUint64(pos)):d.getUint32(pos);
   const count=d.getUint32(map[k]+4);
   if(!count||samples.length+count>a.n||d.getUint32(map[k]+8)!==1)return;
   for(let j=0;j<count;j++){
    const i=samples.length,size=fixed||d.getUint32(sizes+12+i*4);
    if(!size||size>32*1024*1024||offset+size>a.file.size)return;
    if(!key||key.has(i))sync=i;
    if(sync<0)return;
    samples.push({offset,size,sync,f:rank[i]});offset+=size;
   }
  }
  if(samples.length===a.n)return {samples,order,config};
 }
 function direct(a,{samples,order,config},check){
  const ready=new Map(),index=new Map(a.pts.map((t,i)=>[Math.round(t*1e6),i]));
  let decoder,failed,from=0,next=0,prior=-1,buffer,base;
  function close(){
   if(decoder&&decoder.state!=='closed')decoder.close();
   decoder=null;
   for(const p of ready.values())p.close();
   ready.clear();buffer=null;
  }
  function restart(f){
   close();from=f;next=samples[order[f]].sync;
   decoder=new VideoDecoder({
    output(p){
     const i=index.get(p.timestamp);
     if(i==null||p.displayWidth!==a.v.videoWidth||p.displayHeight!==a.v.videoHeight){
      failed=true;p.close();return;
     }
     if(i<from||ready.has(i)){p.close();return}
     ready.set(i,p);
    },error(){failed=true}
   });
   decoder.configure(config);
  }
  async function get(f){
   if(f===prior&&ready.has(f))return ready.get(f);
   if(!decoder||f!==prior+1)restart(f);
   else{ready.get(prior)?.close();ready.delete(prior);from=f}
   const expires=performance.now()+6000;
   let flushed=false;
   while(!ready.has(f)){
    check();
    if(failed||flushed||performance.now()>expires||ready.size>20)throw Error('decode');
    if(next>=a.n){
     await decoder.flush();flushed=true;
    }else if(decoder.decodeQueueSize>3||next>order[f]+18){
     // Flushing between samples makes the next delta frame undecodable.
     await new Promise(resolve=>setTimeout(resolve,2));
    }else{
     const i=next++,q=samples[i];
     if(!buffer||q.offset<base||q.offset+q.size>base+buffer.byteLength){
      base=q.offset;
      buffer=await a.file.slice(base,base+Math.max(1048576,q.size)).arrayBuffer();
     }
     decoder.decode(new EncodedVideoChunk({type:q.sync===i?'key':'delta',timestamp:Math.round(a.pts[q.f]*1e6),
      data:new Uint8Array(buffer,q.offset-base,q.size)}));
    }
   }
   if(failed)throw Error('decode');
   prior=f;
   return ready.get(f);
  }
  return {get,close};
 }
 // A separate, visible playsinline video prevents another export (or a seek
 // in the UI) from reusing the old player's last composited frame.
 function native(a,stage,check){
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1920/Math.max(a.v.videoWidth,a.v.videoHeight));
  canvas.width=Math.round(scale*a.v.videoWidth);canvas.height=Math.round(scale*a.v.videoHeight);
  const c=canvas.getContext('2d',{alpha:false}),tiny=document.createElement('canvas');
  tiny.width=96;tiny.height=54;
  const probe=tiny.getContext('2d',{willReadFrequently:true});
  let url,v,prior=-1,prev,repeats=0,since;
  function close(){
   if(v){v.pause();v.removeAttribute('src');v.load();v.remove();v=null}
   if(url){URL.revokeObjectURL(url);url=null}
  }
  async function start(){
   close();
   v=document.createElement('video');v.className='filmSource';v.defaultMuted=v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
   v.setAttribute('aria-hidden','true');
   stage.prepend(v);v.classList.add('decodeSource');
   url=URL.createObjectURL(a.file);
   await new Promise((resolve,reject)=>{
    const done=ok=>{clearTimeout(timer);v.onloadeddata=v.onerror=null;ok?resolve():reject(Error('sync'))};
    const timer=setTimeout(()=>done(false),10000);
    v.onloadeddata=()=>done(true);v.onerror=()=>done(false);v.src=url;v.load();
   });
  }
  const tick=()=>new Promise(resolve=>{
   const id=requestAnimationFrame(()=>{clearTimeout(timer);resolve()});
   const timer=setTimeout(()=>{cancelAnimationFrame(id);resolve()},100);
  });
  async function capture(f,part=.5){
   if(!v)await start();
   check();
   const lo=sec(a,f),hi=f+1<a.n?sec(a,f+1):v.duration;
   let handle,shown=false;
   function presented(_,info){
    if(info.mediaTime>=lo-.001&&info.mediaTime<hi-.0001)shown=true;
    else handle=v.requestVideoFrameCallback(presented);
   }
   if(v.requestVideoFrameCallback)handle=v.requestVideoFrameCallback(presented);
   try{
    await moveTo({...a,v},f,part);
    await tick();
    if(!shown)await tick();
    check();
    if(v.seeking||v.readyState<2||v.currentTime<lo-.0001||v.currentTime>=hi)throw Error('sync');
    // WebKit can report the requested media time one paint before
    // drawImage sees the new pixels. Avoid baking a stale background
    // into even a single frame of the replay. Bound waits for true stills.
    for(let i=0;;i++){
     c.drawImage(v,0,0,canvas.width,canvas.height);
     probe.drawImage(canvas,0,0,tiny.width,tiny.height);
     const pixels=probe.getImageData(0,0,tiny.width,tiny.height).data;
     const same=prev&&pixels.every((x,j)=>prev[j]===x);
     if(!same||i>=3)return {pixels,shown,same};
     if(i===1&&prior!==f){
      // A rounded keyframe seek may stick on the preceding picture.
      // Seek inside the same sample again, without crossing its end.
      const alternate={...a,v};
      place(alternate,f,.78);
      await moveTo(alternate,f,.78);
     }
     await tick();check();
    }
   }finally{if(handle!=null)v.cancelVideoFrameCallback(handle)}
  }
  async function get(f){
   if(f===prior)return canvas; // Deliberate coaching hold.
   let q;
   try{q=await capture(f)}catch(e){
    check();await start();q=await capture(f);
   }
   if(q.same&&!q.shown&&prior>=0&&!repeats){
    // Near the end of a GOP the same decoder can keep serving its
    // previous texture even after a second seek. Confirm in isolation.
    await start();q=await capture(f,.7);
   }
   repeats=q.same?repeats+1:0;
   if(!q.same)since=f;
   if(repeats>=3){
    const first=P(a,since),last=P(a,f);
    const moving=[0,1,6,7,8,9,12,13].some(k=>first[k]&&last[k]&&
     Math.hypot(first[k].x-last[k].x,first[k].y-last[k].y)>Math.max(2,a.v.videoHeight*.005));
    if(moving)throw Error('sync');
    // Recheck suspected stale pixels with a fresh decoder. For a true still,
    // a matching presentation timestamp is valid even with identical pixels.
    await start();q=await capture(f);
    if(!q.same||!q.shown)throw Error('sync');
    repeats=0;
   }
   prev=q.pixels;prior=f;
   return canvas;
  }
  return {get,close};
 }
 async function open(a,stage,check,directOnly=false){
  let reader,backup;
  if(window.VideoDecoder&&window.EncodedVideoChunk&&a.pts){
   try{
    const data=await timings(a.file,a.v.duration,info=>table(a,info));
    if(data&&(await VideoDecoder.isConfigSupported(data.config)).supported)reader=direct(a,data,check);
   }catch{/* Fall back to the native media pipeline. */}
  }
  if(directOnly&&!reader)return null;
  return {
   get direct(){return !!reader},
   async get(f){
    if(reader){
     try{return await reader.get(f)}catch{reader.close();reader=null;check()}
    }
    backup??=native(a,stage,check);
    return backup.get(f);
   },
   close(){reader?.close();backup?.close()}
  };
 }
 return {open};
})();
