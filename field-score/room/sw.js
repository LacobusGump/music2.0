const cacheName='begump-room-core-1'
const home=new URL('./',self.location.href).href
const files=['./','./room.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'].map(f=>new URL(f,home).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('begump-room-core-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET')return
 url.search=''
 if(!files.includes(url.href))return
 event.respondWith((async()=>{
  try {
   const res=await fetch(req)
   if(res.ok){
    try{const cache=await caches.open(cacheName);await cache.put(url.href,res.clone())}catch{}
    return res
   }
   return await caches.match(url.href,{cacheName})||res
  }catch(err){
   const saved=await caches.match(url.href,{cacheName})
   if(saved)return saved
   throw err
  }
 })())
})
