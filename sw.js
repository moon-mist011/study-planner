const CACHE_NAME = "study-agile-v70";
const APP_FILES = [
  "./",
  "./index.html",
  "./admin",
  "./admin.html",
  "./admin.js",
  "./styles.css",
  "./app.js",
  "./firebase-config.js",
  "./modules/account-data.js",
  "./modules/admin-access.js",
  "./modules/admin-content.js",
  "./modules/analytics.js",
  "./modules/app-version.js",
  "./modules/auth-messages.js",
  "./modules/date-utils.js",
  "./modules/format.js",
  "./modules/google-calendar.js",
  "./modules/placement.js",
  "./modules/pool-operations.js",
  "./modules/record-logic.js",
  "./modules/schedule-logic.js",
  "./modules/state-model.js",
  "./modules/study-records.js",
  "./modules/study-time.js",
  "./modules/tutorial.js",
  "./terms/terms-of-service.html",
  "./terms/privacy-policy.html",
  "./manifest.json",
  "./icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(APP_FILES.map(async (url) => {
        const response = await fetch(url, { cache: "no-store" });
        if (response.ok) await cache.put(url, response);
      }));
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request, { cache: "no-store" })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || caches.match("./index.html"))),
  );
});