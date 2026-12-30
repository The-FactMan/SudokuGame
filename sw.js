const prefix = "sudoku-garden-" + self.registration.scope + "-";
const version = prefix + "22";
const files = [
  "./", "./index.html", "./manifest.webmanifest", "./css/sudoku.css",
  "./js/sudoku.js", "./js/storage.js", "./js/stats.js", "./js/garden.js",
  "./js/effects.js", "./js/puzzle.js", "./assets/book.webp",
  "./assets/book-cherry.webp", "./assets/book-forest.webp", "./assets/book-night.webp",
  "./assets/garden-items.webp", "./assets/mission-plants.webp", "./assets/icon-192.png", "./assets/icon-512.png",
  ...Array.from({ length: 25 }, (_, i) => "./assets/garden-" + (i + 1) + ".webp"),
  ...Array.from({ length: 20 }, (_, i) => "./assets/plant-" + (i + 1) + ".webp")
];
self.addEventListener("install", event => {
  // 브라우저가 임시로 갖고 있던 옛 파일이 새 캐시에 섞이지 않게 항상 서버에서 받는다.
  const requests = files.map(file => new Request(file, { cache: "reload" }));
  event.waitUntil(caches.open(version).then(cache => cache.addAll(requests)));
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
