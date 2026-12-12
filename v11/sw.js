const name = "monis-shell-v11-3";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "app.js",
          "update.js",
          "config.js",
          "sdk.js",
        ]),
      )
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) => {
  const u = new URL(e.request.url);
  if (u.origin === location.origin && e.request.method === "GET")
    e.respondWith(
      caches
        .open(name)
        .then(
          async (c) =>
            (await c.match(e.request, { ignoreSearch: true })) ||
            fetch(e.request),
        ),
    );
};
