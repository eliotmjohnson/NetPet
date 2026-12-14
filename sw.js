// Net Pet service worker: keeps the whole app on the device so it opens instantly and works offline.
// Strategy: answer from the cache right away, and refresh the cache from the network in the background,
// so a new version arrives on the next launch. Bump VERSION when the list of files changes.
const VERSION = "netpet-v1.12.0";
const SHELL = [
  "./",
  "index.html",
  "style.css",
  "manifest.webmanifest",
  "js/main.js",
  "js/brain.js",
  "js/needs.js",
  "js/state.js",
  "js/pet-view.js",
  "js/room3d.js",
  "js/pwa.js",
  "js/mind.js",
  "js/growth.js",
  "js/icons.js",
  "js/nav.js",
  "vendor/three.module.min.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      // The app's own page ("./" or "./index.html", with any query string) is one cache entry,
      // so it opens offline however it was launched. Other files are cached as themselves.
      const root = new URL("./", self.location).href;
      const url = new URL(req.url);
      const isApp = req.mode === "navigate" && (url.href.split("?")[0] === root || url.pathname.endsWith("/index.html"));
      const key = isApp ? root : req;
      const cached = await cache.match(key, { ignoreSearch: isApp });
      // "no-cache" checks with the server, so the browser's own HTTP cache (GitHub Pages lets it keep
      // files for 10 minutes) can't hand back the old version and hold an update back a launch.
      const fresh = fetch(req, { cache: "no-cache" })
        .then((res) => {
          if (res.ok && res.type === "basic") cache.put(key, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(fresh);
        return cached;
      }
      return (await fresh) || new Response("Offline", { status: 503, statusText: "Offline" });
    }),
  );
});
