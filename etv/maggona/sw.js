self.oninstall = (e) =>
  e.waitUntil(caches.open("etv-maggona-shell").then((c) => c.add("./")));
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) => {
  if (
    e.request.mode === "navigate" &&
    new URL(e.request.url).origin === location.origin
  )
    e.respondWith(
      fetch(e.request)
        .then(async (r) => {
          if (r.ok)
            try {
              await (await caches.open("etv-maggona-shell")).put("./", r.clone());
            } catch {}
          return r;
        })
        .catch(() => caches.match("./")),
    );
};
