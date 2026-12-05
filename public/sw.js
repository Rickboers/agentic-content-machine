// Service worker: push notifications, and the app's code kept on the device
// so it opens fast. Only fingerprinted files are kept (they never change);
// pages and data always come from the server.
const CODE = "acm-code-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("acm-code-") && k !== CODE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/_next/static/")) return;
  event.respondWith(
    caches.open(CODE).then(async (cache) => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const res = await fetch(event.request);
      if (res.ok) {
        await cache.put(event.request, res.clone());
        // Old releases' files pile up; keep the newest few hundred.
        const keys = await cache.keys();
        for (const old of keys.slice(0, Math.max(0, keys.length - 300))) await cache.delete(old);
      }
      return res;
    }),
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "Content Machine" };
  }
  const tasks = [
    self.registration.showNotification(data.title || "Content Machine", {
      body: data.body || "",
      tag: data.tag || undefined,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url || "/" },
    }),
  ];
  if (typeof data.badge === "number" && self.navigator.setAppBadge) tasks.push(self.navigator.setAppBadge(data.badge).catch(() => {}));
  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
