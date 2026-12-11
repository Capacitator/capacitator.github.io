/* Sasta saman: the offline copy of this page. Copyright (c) 2026 Sufal Chhabra. All rights reserved.

   What it does, and nothing more:
   - The page (HTML): network first, so an update shows as soon as the phone is online. Offline, the saved copy opens,
     also for links like ?q=atta+5+kg. When the page has changed, its files are refreshed before it is shown, so new
     HTML never runs with old JavaScript.
   - The page's own files (FILES below): saved copy first, then refreshed in the background for next time.
   - The Geist Mono font from Google Fonts: saved after the first load so the page looks the same offline.
   - Everything else (store sites, the Google tag, the rest of this website): not touched.

   The price list is not in here. It lives in localStorage (key sasta.saman.log.v1) and never passes through this file.
   Change VERSION to make every phone drop its saved copy and fetch everything again. */
var VERSION = 'sasta-saman-v1';
var PREFIX = 'sasta-saman-';
var ROOT = new URL('./', self.location.href).href;   // https://capacitator.github.io/sasta/saman/
// The files index.html loads. Keep this in step with its <link> and <script> tags.
var FILES = ['./', 'saman.css', 'track.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  '../sasta.css', '../js/shop.js', '../js/shopapp.js', '/img/sufal-face.jpg'].map(function (f) { return new URL(f, ROOT).href; });
var FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
var OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sasta saman</title>' +
  '<p style="font:16px/1.5 ui-monospace,Menlo,monospace;max-width:30rem;margin:2rem auto;padding:0 1rem">You are offline and this page has not been saved on this phone yet. Open it once with internet and it will work offline after that.</p>';

function store() { return caches.open(VERSION); }
// Saving never throws: a reply that cannot be stored is still passed on to the page.
function keep(cache, key, res) { return res && res.ok && !res.redirected ? cache.put(key, res).catch(function () {}) : Promise.resolve(); }
// Fetch every file again and save it. One missing file must not stop the rest.
function refresh(cache, files) {
  return Promise.all(files.map(function (u) {
    return fetch(new Request(u, { cache: 'no-cache' })).then(function (res) { return keep(cache, u, res); }).catch(function () {});
  }));
}
function stamp(res) { return res ? res.headers.get('ETag') || res.headers.get('Last-Modified') || '' : ''; }
function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }

self.addEventListener('install', function (event) {
  event.waitUntil(store().then(function (cache) { return refresh(cache, FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    // Only this page's old copies. Other parts of the site may keep caches of their own on the same address.
    return Promise.all(names.map(function (n) { return n.indexOf(PREFIX) === 0 && n !== VERSION ? caches.delete(n) : null; }));
  }).then(function () { return self.clients.claim(); }));
});

// HTML: network first. The copy is saved without the ?q= part, so one copy serves every link.
function page(request) {
  return fetch(request).then(function (res) {
    // The host is up but broken (a 5xx page): the saved copy is more use than an error page.
    if (res && res.status >= 500) return caches.match(ROOT).then(function (hit) { return hit || res; });
    if (!res || !res.ok || res.redirected) return res;
    return store().then(function (cache) {
      return cache.match(ROOT).then(function (old) {
        var same = stamp(res) !== '' && stamp(res) === stamp(old), saved = cache.put(ROOT, res.clone()).catch(function () {});
        if (same) return res;
        // The page changed: bring its CSS and JavaScript up to date first, but never keep anyone waiting more than 3 seconds.
        return Promise.race([Promise.all([saved, refresh(cache, FILES.slice(1))]), wait(3000)]).then(function () { return res; }, function () { return res; });
      });
    });
  }).catch(function () {
    return caches.match(ROOT).then(function (hit) {
      return hit || new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    });
  });
}
// Own files: the saved copy answers at once, the network refreshes it for next time.
function file(event) {
  return store().then(function (cache) {
    return cache.match(event.request).then(function (hit) {
      var fresh = fetch(event.request).then(function (res) { return keep(cache, event.request, res.clone()).then(function () { return res; }); });
      if (!hit) return fresh;
      event.waitUntil(fresh.catch(function () {}));
      return hit;
    });
  });
}
// The font: its stylesheet is asked for without CORS, which gives a reply that cannot be checked. Ask again with CORS and keep that.
function font(event) {
  return store().then(function (cache) {
    return cache.match(event.request).then(function (hit) {
      return hit || fetch(event.request.url, { mode: 'cors', credentials: 'omit' }).then(function (res) {
        return keep(cache, event.request, res.clone()).then(function () { return res; });
      }).catch(function () { return fetch(event.request); });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url), plain = url.origin + url.pathname;
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') { if (plain === ROOT || plain === ROOT + 'index.html') event.respondWith(page(request)); return; }
    if (FILES.indexOf(url.href) >= 0) event.respondWith(file(event));
    return;
  }
  if (FONTS.indexOf(url.hostname) >= 0) event.respondWith(font(event));
});
