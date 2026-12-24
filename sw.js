// Keeps the whole scrapbook on the phone, so it opens fast and works offline.
const V = "book";
self.addEventListener("install", e => e.waitUntil((async () => { const c = await caches.open(V), fs = await (await fetch("files.json", { cache: "no-store" })).json();
  await Promise.all(fs.map(async f => { if (!/-[0-9a-f]{8}\.bin$/.test(f) || !(await c.match(f))) await c.add(new Request(f, { cache: "no-cache" })); })); await self.skipWaiting(); })()));
self.addEventListener("activate", e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await clients.claim(); })()));
self.addEventListener("fetch", e => { if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return; e.respondWith((async () => {
  const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: true });
  if (hit && !/(\/|index\.html|app\.js|m-list\.bin)$/.test(new URL(e.request.url).pathname)) return hit;
  const net = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
  if (!hit) return net; net.catch(() => {});
  return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit.clone()), 1500))]);
})()); });
// build 1798084909
