const V = "nba-v172";
const SHELL = ["/", "/style.css", "/core.js", "/mia.js", "/partite.js", "/conto.js", "/statistiche.js", "/strumenti.js", "/giocatore.js", "/live.js", "/esplora.js", "/idee.js", "/combo.js", "/nuova.js", "/app.js", "/manifest.webmanifest", "/icon-192.png", "/apple-touch-icon.png"];
const IMG = "nba-img"; // loghi, foto, font e icone: restano tra una versione e l'altra
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== IMG).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// v166: l'app si apre subito dalla copia salvata e si aggiorna in sottofondo (prima aspettava sempre la rete)
async function taglia(c) { const ks = await c.keys(); if (ks.length > 700) await Promise.all(ks.slice(0, ks.length - 600).map((k) => c.delete(k))); }
self.addEventListener("fetch", (e) => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== "GET") return;
  if (u.origin === location.origin) {
    if (u.pathname.startsWith("/api/") || q.cache === "no-store" || q.cache === "reload") return; // le richieste «senza cache» (controllo versione) vanno in rete
    e.respondWith(caches.open(V).then(async (c) => {
      const hit = await c.match(q);
      const rete = fetch(q, { cache: "no-cache" }).then((r) => { if (r.ok) c.put(q, r.clone()); return r; }).catch(() => null);
      if (hit) { e.waitUntil(rete); return hit; }
      return (await rete) || Response.error();
    }));
    return;
  }
  if (/(^|\.)espncdn\.com$|^media-cdn\.(cortextech\.io|incrowdsports\.com)$|^lba-media\.s3\.eu-south-1\.amazonaws\.com$|^cdn\.jsdelivr\.net$|^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open(IMG).then(async (c) => {
      const hit = await c.match(q); if (hit) return hit;
      try { const r = await fetch(q); if (r.ok || r.type === "opaque") { c.put(q, r.clone()); if (Math.random() < 0.02) e.waitUntil(taglia(c)); } return r; } catch (err) { return Response.error(); }
    }));
  }
});

// notifiche: il server avvisa senza testo, qui si scarica l'ultimo avviso e lo si mostra
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let a = { titolo: "NBA Schedine", testo: "Apri l'app per vedere le giocate", url: "/#/" };
    try {
      let id = "";
      try { const sb = await self.registration.pushManager.getSubscription(); if (sb) id = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sb.endpoint)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join(""); } catch {}
      const r = await fetch("/api/ultimo-avviso?id=" + id, { cache: "no-store" }); if (r.ok) a = await r.json();
    } catch {}
    const tag = a.tag || (/partita\/\d+/.exec(a.url || "") || [])[0]; // stessa partita: la notifica nuova sostituisce la vecchia
    await self.registration.showNotification(a.titolo, { body: a.testo, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: a.url || "/#/" }, ...(tag ? { tag, renotify: true } : {}) });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/#/";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => { for (const c of l) if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } return clients.openWindow(url); }));
});
