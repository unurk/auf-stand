const CACHE = 'aufstand-news-v3';
const LEGACY = ['copilot-v2'];
const SHELL = ['./', './index.html', './dossier.html', './archiv/index.html',
  './aufstand-192.png', './aufstand-512.png', './aufstand-touch.png', './zeichen.svg'];

self.addEventListener('install', e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))));
});

self.addEventListener('activate', e=>{
  e.waitUntil((async()=>{
    // Only migrate this app. Other apps on the same origin share CacheStorage.
    await Promise.all(LEGACY.map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e=>{
  const req=e.request;
  if(req.method!=='GET' || req.headers.has('Range'))return;
  if(req.cache === 'no-store') return;
  const url=new URL(req.url);
  if(url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope))return;
  const path=url.pathname.slice(new URL(self.registration.scope).pathname.length);
  const clip=/^stimmen\/[a-f0-9]{64}\.mp3$/.test(path);
  const index=path==='stimmen/index.json';
  if(!clip && !index && req.mode!=='navigate' && !SHELL.includes('./'+path))return;
  const key=path===''||path==='index.html'?'./index.html':req;
  const cache=caches.open(CACHE).catch(()=>null);
  const local=async()=>{
    const store=await cache;
    if(!store)return;
    return (await store.match(key)) ||
      (req.mode==='navigate' && await store.match('./index.html'));
  };
  // Only immutable, content-addressed audio may bypass the network.
  const network=(async()=>{
    if(clip){
      const hit=await local().catch(()=>null);
      if(hit)return {response:hit};
    }
    const response=await fetch(req);
    // During publication Pages can briefly omit the audio directory.
    // The app checks edition, article text and MP3 length before playing.
    if(index && !response.ok){
      const hit=await local().catch(()=>null);
      if(hit)return {response:hit};
    }
    const copy=response.ok && response.status!==206 ? response.clone() : null;
    return {response,copy};
  })();
  const write=network.then(async({copy})=>{
    if(!copy)return;
    const store=await cache;
    if(!store)return;
    if(clip){
      const bytes=new Uint8Array(await copy.clone().arrayBuffer());
      if(bytes.length<2000 || bytes[0]!==255)return;
    }
    if(index){
      const info=await copy.clone().json();
      if(!info.edition || !info.clips)return;
      const keep=new Set(Object.values(info.clips).map(c=>c.file));
      if(!keep.size)return;
      await store.put(key,copy);
      for(const saved of await store.keys()){
        if(saved.url.startsWith(self.registration.scope+'stimmen/') &&
            saved.url.endsWith('.mp3') && !keep.has(saved.url.split('/').pop()))await store.delete(saved);
      }
      return;
    }
    await store.put(key,copy);
  });
  e.waitUntil(write.catch(()=>{}));
  e.respondWith(network.then(({response})=>response).catch(async()=>
    (await local().catch(()=>null)) || Response.error()));
});

self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data.json(); } catch(err){}
  e.waitUntil(self.registration.showNotification(d.title || 'auf-stand', {
    body: d.body || '', icon: './aufstand-192.png', badge: './aufstand-192.png',
    data: { url: d.url || './index.html' }, tag: 'lagebild'
  }));
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './index.html';
  e.waitUntil(clients.matchAll({type:'window'}).then(function(list){
    for(var i=0;i<list.length;i++){ if('focus' in list[i]) return list[i].focus(); }
    if(clients.openWindow) return clients.openWindow(target);
  }));
});
