import {CACHE_NAME,CACHE_PREFIX,urls,cacheKey} from './cache-plan.mjs';
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE_NAME);
 try{await cache.addAll(urls(self.registration.scope).map(url=>new Request(url,{credentials:'omit',cache:'reload'})))}catch(e){await caches.delete(CACHE_NAME);throw e}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(CACHE_PREFIX)&&key!==CACHE_NAME)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const key=cacheKey(event.request.url,self.registration.scope,event.request.method);if(!key)return;
 // No runtime cache of external requests, auth, private libraries, published links or student data.
 event.respondWith((async()=>{const hit=await caches.match(key,{cacheName:CACHE_NAME});return hit||fetch(event.request)})());
});
