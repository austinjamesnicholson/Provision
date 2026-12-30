const CACHE='provision-sites-v1-20261207';
const ASSETS=['/app.html','/seed.js','/js/app.js','/js/cloud.js','/css/styles.css','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('provision-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  // Never cache identity, APIs, redirects, or sign-in/out responses.
  if(event.request.method!=='GET'||url.origin!==self.location.origin||
      url.pathname.startsWith('/api/')||url.pathname.startsWith('/signin-with-chatgpt')||
      url.pathname.startsWith('/signout-with-chatgpt')||url.pathname.startsWith('/callback'))return;
  if(!ASSETS.includes(url.pathname)&&url.pathname!=='/')return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok&&!response.redirected&&ASSETS.includes(url.pathname)) {
      const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(url.pathname,copy));
    }
    return response;
  }).catch(()=>caches.match(url.pathname==='/'?'/app.html':url.pathname).then(response=>response||Response.error())));
});
