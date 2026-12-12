(async function boot() {
  const pinned =
    "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE5ni1A7jPRWnWbfAMS9WD/WhoFZq6XzD/OzC4N7zbHJMeaQnFaSZJNuQwbfh6NjIjsGFxjAecG1XW3azhu6/1/Q==";
  const bundled = 1102;
  const nativeBuild = 1102;
  const endpoint =
    "https://raw.githubusercontent.com/newmonisstore2026-code/new-monis-display-board-/test-v1.1/test-release.json";
  const saved = "nm11-signed-release";
  const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const verify = async (envelope) => {
    const key = await crypto.subtle.importKey(
      "spki",
      decode(pinned),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const { payload, signature } = envelope;
    if (
      typeof payload !== "string" ||
      !(await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        key,
        decode(signature),
        new TextEncoder().encode(payload),
      ))
    )
      throw Error("Invalid signature");
    const release = JSON.parse(payload);
    if (
      release.channel !== "nm-test-v11" ||
      !Number.isSafeInteger(release.version) ||
      !release.html ||
      !release.js
    )
      throw Error("Invalid release");
    return release;
  };
  let version = bundled,
    candidate,
    pending = false,
    checking = false;
  try {
    const stored = localStorage.getItem(saved);
    if (stored) {
      const verified = await verify(JSON.parse(stored));
      if (verified.version > bundled) candidate = verified;
    }
  } catch {}
  const fallback = () => {
    localStorage.removeItem(saved);
    location.reload();
  };
  if (candidate) {
    const doc = new DOMParser().parseFromString(candidate.html, "text/html");
    document.head.querySelector("style").textContent =
      doc.querySelector("style").textContent;
    document.body.replaceChildren(...Array.from(doc.body.childNodes));
    version = candidate.version;
  }
  const script = document.createElement("script");
  script.src = candidate
    ? URL.createObjectURL(new Blob([candidate.js], { type: "text/javascript" }))
    : "./app.js";
  const loaded = new Promise((ok, fail) => {
    script.onload = ok;
    script.onerror = fail;
  });
  document.body.append(script);
  try {
    await loaded;
    if (!window.nmReady) throw Error();
  } catch {
    if (candidate) return fallback();
    document.getElementById("updateState").textContent = "Reload to retry";
    return;
  }
  if (candidate) URL.revokeObjectURL(script.src);
  const button = document.getElementById("checkUpdate"),
    label = document.getElementById("updateState");
  const show = (t) => (label.textContent = "V1.1 · " + version + " · " + t);
  const ready = window.nmReady;
  async function check(manual = false) {
    if (checking) return;
    if (pending) {
      if (manual && ready.safe()) location.reload();
      else show("Ready · Reopen app / නැවත විවෘත කරන්න");
      return;
    }
    if (!navigator.onLine) return show("Offline · නොබැඳි");
    checking = true;
    button.disabled = true;
    show("Checking…");
    try {
      if (manual) await ready.sync();
      const response = await fetch(
        endpoint + "?check=" + Math.floor(Date.now() / 300000),
        {
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!response.ok) throw Error();
      const envelope = await response.json();
      const release = await verify(envelope);
      if (
        Number.isSafeInteger(release.native) &&
        release.native > nativeBuild
      ) {
        const link = document.getElementById("nativeUpdate");
        link.hidden = false;
        link.textContent = "Android Update · APK " + release.native;
        link.href =
          endpoint.replace("test-release.json", "New-Monis-TEST.apk") +
          "?build=" +
          release.native;
      }
      if (release.version <= version) {
        show(
          document.getElementById("nativeUpdate").hidden
            ? "Up to date · යාවත්කාලීනයි"
            : "Android update available",
        );
        return;
      }
      localStorage.setItem(saved, JSON.stringify(envelope));
      pending = true;
      show("Ready · Reopen app / නැවත විවෘත කරන්න");
      button.textContent = "Apply update · යොදන්න";
      if (
        ready.safe() &&
        (manual ||
          (document.getElementById("login").hidden === false &&
            document.activeElement === document.body))
      )
        location.reload();
    } catch {
      show("Update check failed · නැවත උත්සාහ කරන්න");
    } finally {
      checking = false;
      button.disabled = false;
    }
  }
  button.onclick = () => check(true);
  window.addEventListener("online", () => check());
  setInterval(() => check(), 300000);
  check();
})();
