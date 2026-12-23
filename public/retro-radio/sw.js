const CACHE_NAME = "retro-radio-shell-v44";
const SHELL_FILES = [
  "./",
  "./index.html?v=44",
  "./radio.css?v=44",
  "./radioQueue.js?v=39",
  "./audioSource.js?v=38",
  "./jamendoPlayer.js?v=1",
  "./radio.js?v=44",
  "./community.js?v=4",
  "./privacy.html",
  "./terms.html",
  "./pwa.js?v=39",
  "./assets/worlds/desi-market.jpg",
  "./assets/worlds/rainy-evening.jpg",
  "./assets/worlds/night-drive.jpg",
  "./assets/worlds/radio-room.jpg",
  "./assets/worlds/safar.jpg",
  "./assets/worlds/golden-memories.jpg",
  "./assets/worlds/city-nights.jpg",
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
