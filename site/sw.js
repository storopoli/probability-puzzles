"use strict";

// The build fills in these two lines from the files it wrote: a version made
// from their contents, and the list of what to keep for offline reading.
const VERSION = "dev";
const PRECACHE = [];

// The origin may be shared with other sites, so touch only these caches.
const PREFIX = "probability-puzzles-";
const CACHE = PREFIX + VERSION;
// The proof's fonts are large: they are kept when a reader first opens a
// derivation, in a cache that outlives a new version of the site.
const FONT_CACHE = `${PREFIX}fonts`;

const isCacheable = (response) => response.status === 200 && response.type === "basic";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        // "reload" skips the browser's own cache, which may be a version behind.
        cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(PREFIX))
            .filter((name) => name !== CACHE && name !== FONT_CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Network first, then the cache. A run's seed is in the query string, which
// the cache leaves out: every run of a puzzle is the same page.
async function answer(event, url) {
  const key = url.origin + url.pathname;
  const cache = await caches.open(url.pathname.includes("/fonts/stix-") ? FONT_CACHE : CACHE);
  try {
    const response = await fetch(event.request);
    if (isCacheable(response)) event.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch {
    return (
      (await cache.match(key)) ??
      new Response("Offline", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(answer(event, url));
});
