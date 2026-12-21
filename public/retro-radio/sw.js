const CACHE_NAME = "retro-radio-shell-v32";
const SHELL_FILES = [
  "./",
  "./index.html?v=32",
  "./radio.css?v=32",
  "./radioQueue.js?v=32",
  "./audioSource.js?v=32",
  "./radio.js?v=32",
  "./pwa.js?v=32",
  "./rainy-market-background.png",
  "./rainy-street.svg",
  "./assets/rainy-night-market-reflections.png",
  "./radio-icon.svg",
  "./manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("retro-radio-shell-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET" || requestUrl.origin !== self.location.origin) return;
  const isShellFile = SHELL_FILES.some((file) => new URL(file, self.registration.scope).href === requestUrl.href);
  if (!isShellFile) return;

  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
