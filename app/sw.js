const CACHE = "aifm-app-20270101-2";
const PRECACHE = ["./", "./index.html", "./css/app.css?v=20261204", "./js/live.js?v=20270101-2", "./js/app.js?v=20270101-2", "./manifest.webmanifest", "./offline.html", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-96.png", "./icons/apple-touch-icon.png", "./icons/favicon-32.png", "./icons/maskable-512.png"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("aifm-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  // Only maintain this app's shell; never intercept news, streams or API data.
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(new URL("./", self.location.href).pathname) || url.pathname.includes("/api/") || url.pathname.includes("/listen/")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request, { cache: "no-cache" });
      if (response.ok && response.type !== "opaque") await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      if (event.request.mode === "navigate") return cache.match("./offline.html");
      throw error;
    }
  })());
});
