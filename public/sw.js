const CACHE_PREFIX = `direito-em-rede:${self.registration.scope}`;
const CACHE_NAME = `${CACHE_PREFIX}v5`;
const APP_SHELL = ["./", "./styles.css", "./app.js?v=2", "./icon.svg", "./manifest.webmanifest"]
  .map((asset) => new URL(asset, self.registration.scope).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  const scopeUrl = new URL(self.registration.scope);
  if (event.request.method !== "GET" || requestUrl.origin !== scopeUrl.origin) return;
  if (!requestUrl.pathname.startsWith(scopeUrl.pathname)) return;
  const relativePath = requestUrl.pathname.slice(scopeUrl.pathname.length);
  if (relativePath.startsWith("api/")) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && response.type === "basic") {
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, response.clone())));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request, { cacheName: CACHE_NAME });
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          const shell = await caches.match(APP_SHELL[0], { cacheName: CACHE_NAME });
          if (shell) return shell;
        }
        return Response.error();
      })
  );
});
