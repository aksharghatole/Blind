const CACHE='colour-lens-v10';
const FILES=['./','./index.html','./sampler.js','./manifest.webmanifest','./icon.svg'];
const urls=new Set(FILES.map(f=>new URL(f,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('colour-lens-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));

async function cachedResponse(req){
 try{
  const cache=await caches.open(CACHE);
  return (await cache.match(req))||(req.mode==='navigate'?await cache.match('./index.html'):null);
 }catch(err){return null}
}

async function networkFirst(req){
 let res;
 try{res=await fetch(req)}catch(err){return (await cachedResponse(req))||Response.error()}
 if(res.ok&&urls.has(req.url)){
  // Storage failures must not discard a valid online response.
  try{const cache=await caches.open(CACHE);await cache.put(req,res.clone())}catch(err){}
 }
 // A temporarily unavailable host should not strand an installed offline app.
 // Preserve genuine 4xx responses and never replace a failed request with an unrelated asset.
 if(res.status>=500&&res.status<=599)return (await cachedResponse(req))||res;
 return res;
}

self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
 if(req.mode!=='navigate'&&!urls.has(req.url))return;
 e.respondWith(networkFirst(req));
});
