// Strictly static assets for the standalone offline practice page only.
export const CACHE_NAME='anna-eduplay-offline-public-r14';
export const CACHE_PREFIX='anna-eduplay-offline-public-';
export const FILES=Object.freeze([
 './','./index.html','./offline.mjs?v=14','./cache-plan.mjs','../favicon.svg',
 '../assets/accessibility.js?v=14','../assets/accessibility.css?v=14','../assets/interactive-games.css?v=8','../assets/mission-lab.css?v=10','../assets/interactive-lessons.css?v=11','../assets/study-lab.css?v=12','./offline.css?v=14',
 '../assets/offline-content.mjs?v=14','../assets/interactive-games.mjs?v=8','../assets/interactive-games.mjs','../assets/interactive-player.mjs?v=8',
 '../assets/mission-engine.mjs?v=10','../assets/mission-format.mjs?v=10','../assets/mission-player.mjs?v=14',
 '../assets/lesson-engine.mjs?v=11','../assets/lesson-format.mjs?v=11','../assets/lesson-player.mjs?v=14',
 '../assets/study-engine.mjs?v=12','../assets/study-format.mjs?v=12','../assets/study-player.mjs?v=14'
]);
export const urls=scope=>FILES.map(file=>new URL(file,scope).href);
export function cacheKey(requestUrl,scope,method='GET'){
 if(method!=='GET')return null;let u;try{u=new URL(requestUrl)}catch{return null}
 if(u.origin!==new URL(scope).origin)return null;
 // Navigate to this one document only; query/hash can never fetch another page or enter the cache.
 if(u.pathname===new URL('./',scope).pathname||u.pathname===new URL('./index.html',scope).pathname){return new URL('./',scope).href}
 return urls(scope).includes(u.href)?u.href:null;
}
