const prefix = "sudoku-garden-" + self.registration.scope + "-";
const version = prefix + "7";
const files = [
  "./", "./index.html", "./manifest.webmanifest", "./css/sudoku.css",
  "./js/sudoku.js", "./js/storage.js", "./js/stats.js", "./js/garden.js",
  "./js/effects.js", "./js/puzzle.js", "./assets/book.webp",
  "./assets/icon-192.png", "./assets/icon-512.png",
  ...[1, 2, 3, 4, 5].map(n => "./assets/garden-" + n + ".webp")
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== version)
    .map(key => caches.delete(key)))));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request, { cacheName: version })
    .then(cached => cached || fetch(event.request)));
});
