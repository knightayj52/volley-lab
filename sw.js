// Cache the public shell only. Never intercept Google, media, or OAuth requests.
const version = 'volley-lab-v1-180';
const files = ['','index.html','style.css','guide.js','film-source.js','film.js','ball-model.js','rally.js','replay.js','kinetics.js','jump.js','precision.js','pinpoint.js','auto-motion.js','auto.js','tracking.js','toss-scan.js','apple-touch-icon.png','maskable.png','app.js','contact.js','evidence.js','cloud.js','spike.js','motion.js','reports.js','chain.js','focus.js','studio.js','pose.js','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest','privacy.html'].map(x=>new URL(x,self.registration.scope).href);
self.addEventListener('install', e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files.map(url=>new Request(url,{cache:"reload"}))))));
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('volley-lab-v1-')&&k!==version).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||!files.includes(r.url)||r.headers.has('Authorization'))return;
 e.respondWith((async()=>{
  const c=await caches.open(version);
  try{
   const response=await fetch(r,{cache:'no-cache'});
   if(response.ok&&!response.redirected)await c.put(r,response.clone());
   return response;
  }catch{return (await c.match(r))||Response.error()}
 })());
});
