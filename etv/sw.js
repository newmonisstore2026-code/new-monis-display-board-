self.oninstall = (e) =>
  e.waitUntil(caches.open("etv-shell").then((c) => c.add("./")));
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) => {
  if (
    e.request.mode === "navigate" &&
    new URL(e.request.url).origin === location.origin && new URL(e.request.url).pathname === "/"
  )
    e.respondWith(
      fetch(e.request)
        .then(async (r) => {
          if (r.ok)
            try {
              await (await caches.open("etv-shell")).put("./", r.clone());
            } catch {}
          return r;
        })
        .catch(() => caches.match("./")),
    );
};
