// PWA servis çalışanı: uygulama kabuğunu önbelleğe alır (ana ekrana eklenebilmesi için).
// API ve canlı akış asla önbelleğe alınmaz.
const CACHE = "avci-v3"; // kabuk değişince artır
const SHELL = ["/", "/style.css", "/app.js", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/") || url.pathname === "/login") return;
  // Önce ağ, olmazsa önbellek (bilgisayar kapalıyken de kabuk açılsın)
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then((r) => {
      if (r.ok) {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      }
      // Tünel bilgisayara ulaşamayınca 502/530 döner: ham hata sayfası yerine kabuk açılsın,
      // panel "Bilgisayara ulaşılamıyor" gösterip kendiliğinden yeniden denesin.
      if (e.request.mode === "navigate" || r.status >= 500)
        return caches.match(e.request).then((m) => m || caches.match("/")).then((m) => m || r);
      return r;
    }).catch(() => caches.match(e.request).then((m) => m || caches.match("/")))
  );
});
// Bildirime dokununca paneli öne getir / aç
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/#found";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
