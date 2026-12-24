// Keeps the whole scrapbook on the phone. Bump V whenever you change photos, videos or code.
const V = "book-1798081648";
self.addEventListener("install", e => e.waitUntil((async () => {
  const files = await (await fetch("files.json", { cache: "no-store" })).json();
  await (await caches.open(V)).addAll(files); await self.skipWaiting();
})()));
self.addEventListener("activate", e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await clients.claim(); })()));
self.addEventListener("fetch", e => { if (e.request.method !== "GET") return; e.respondWith((async () => {
  const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: true });
  if (hit && !/(\/|index\.html|app\.js|\.bin|files\.json)$/.test(new URL(e.request.url).pathname)) return hit;
  try { const r = await fetch(e.request, { cache: "no-cache" }); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { if (hit) return hit; throw x; }
})()); });
