/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
const CACHE = "bishvil-shell-BUILD_ID";
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"];
self.addEventListener("install", event => {
  event.waitUntil(fetch("/offline-assets.json", { cache: "no-store" }).then(response => {
    if (!response.ok) throw new Error("Offline asset manifest unavailable");
    return response.json();
  }).then(assets => caches.open(CACHE).then(cache => cache.addAll([...SHELL, ...assets]))));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("bishvil-shell-") && key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(data.title || "בשביל ישראל", {
    body: data.body || "", icon: "/icon-192.png", badge: "/icon-192.png", dir: "rtl", lang: "he", data: { url: data.url || "/" }
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
    for (const client of windows) if ("focus" in client) return client.focus();
    return self.clients.openWindow(target);
  }));
});
self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  // Never cache authenticated API responses, teacher screens or external media.
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api/") || url.pathname.startsWith("/teacher") ||
      url.pathname.startsWith("/admin") || url.pathname.startsWith("/journal")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { signal: AbortSignal.timeout(3500) }).catch(() => caches.match("/")));
  } else if (url.pathname.startsWith("/_next/static/") || SHELL.includes(url.pathname)) {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
      }
      return response;
    })));
  }
});
