/** @file @brief Versioned, scope-limited offline application shell. */
const CACHE_PREFIX='saeru-v';
const CACHE=CACHE_PREFIX+'4.0.2';
const ASSETS=['./','./index.html','./style.css','./app.mjs','./entry.mjs','./session.mjs','./help.mjs','./game-ui.mjs','./chain.mjs','./chain.html','./route.html','./route.mjs','./route-ui.mjs','./mine.html','./mine.mjs','./mine-ui.mjs','./lines.html','./lines.mjs','./lines-ui.mjs','./number.html','./pixel.html','./number.mjs','./pixel.mjs','./logic-ui.mjs','./manifest.webmanifest','./icon.webp'];
const URLS=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if (event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  const canonical=new URL(url.href);
  canonical.search='';
  canonical.hash='';
  if (event.request.mode==='navigate' && URLS.has(canonical.href)) {
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(canonical.href)).then(cached=>cached??fetch(event.request)));
    return;
  }
  if (!URLS.has(url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(event.request)).then(cached=>cached??fetch(event.request)));
});
