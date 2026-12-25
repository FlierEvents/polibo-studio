// sw.js - keeps a copy of the site on the device, so it opens without a network. The build
// (vite.config.js) fills in the two lines below; this file itself never runs as it is.
const VERSION = '__VERSION__', FILES = __FILES__;
//
// THE TRAP: "look in the copy first" is the obvious way, and with it nobody ever gets a new
// version, because the old page is always found. The files come in two kinds:
//
//      index.html          same name, new content     network first, the copy after 3 s
//      assets/x-B7f2.js    new content, new name      copy first: it can never be out of date
//
// The page names the assets it needs, so a fresh page brings fresh assets with it.
const CACHE = 'polibo-' + VERSION, PAGE = './index.html';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Everything the page needs is loaded at the start, so an older open page misses nothing.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('polibo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const HOME = new URL('./', self.location).pathname;
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Only the paint box itself: privacy.html and the like are ordinary pages.
  if (e.request.mode === 'navigate') { if (url.pathname === HOME || url.pathname === HOME + 'index.html') e.respondWith(page()); return; }
  e.respondWith(caches.match(e.request).then(kept => kept || fetch(e.request)));
});
// 'no-cache' means: ask whether it has changed. Otherwise the browser may answer from its own
// memory for ten minutes, which is how long GitHub allows.
async function page() {
  const fresh = fetch(PAGE, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r; }), kept = await caches.match(PAGE); if (!kept) return fresh;
  return Promise.race([fresh, new Promise(ok => setTimeout(ok, 3000, kept))]).catch(() => kept);
}
