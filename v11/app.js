"use strict";
const $ = (id) => document.getElementById(id);
if (
  TEST &&
  (!/^[a-z]{20}$/.test(TEST.ref) ||
    TEST.ref !== "hmlrniqcccrjemltrkgy" ||
    !TEST.key.startsWith("sb_publishable_"))
)
  throw Error("Unsafe test configuration");
const db =
  TEST &&
  supabase.createClient("https://" + TEST.ref + ".supabase.co", TEST.key, {
    auth: { storageKey: "nm-test-session", detectSessionInUrl: false },
  });
const bucket = db?.storage.from("nm-display-media");
const ns = "nm11-" + (TEST?.ref || "local") + "-";
const local = (k) => JSON.parse(localStorage.getItem(ns + k) || "null");
const save = (k, v) => localStorage.setItem(ns + k, JSON.stringify(v));
const tr = (en, si) => (local("si") ? si : en);
const msg = (t) => ($("notice").textContent = t);
const branch = () => $("branch").value;
const key = () => "published-" + branch();
const data = (r) => {
  if (r.error) throw r.error;
  return r.data;
};
let draft = [],
  library = [],
  active = false,
  busy = false,
  syncing = false,
  playing = false,
  urls = {},
  timer,
  index = 0,
  current,
  revision = 0;
const media = /^[a-f0-9]{64}\.(jpg|png|webp|mp4)$/;
const hash = async (blob) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
async function cache(path, file) {
  if (!media.test(path)) throw Error("Invalid media");
  if (urls[path]) return;
  const c = await caches.open(ns + "media"),
    id = new URL("./media/" + path, location.href).href;
  const hit = await c.match(id);
  const blob = hit
    ? await hit.blob()
    : file || data(await bucket.download("test-v11/" + path));
  if (!hit) {
    if ((await hash(blob)) !== path.split(".")[0])
      throw Error("Invalid digest");
    await c.put(id, new Response(blob));
  }
  urls[path] = URL.createObjectURL(blob);
}
function status(ok) {
  const last = local(key())?.time;
  $("health").textContent = $("status").textContent =
    branch() +
    " • " +
    (navigator.onLine ? tr("Online", "සබැඳි") : tr("Offline", "නොබැඳි")) +
    (ok ? "" : " • " + tr("Sync pending", "යාවත්කාලීන වීමට ඇත")) +
    " • " +
    tr("Last sync", "අවසන් සමමුහුර්තය") +
    " " +
    (last
      ? new Date(last).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })
      : "—");
}
function element(path) {
  const el = document.createElement(/mp4$/.test(path) ? "video" : "img");
  el.src = urls[path];
  el.muted = true;
  el.playsInline = true;
  el.loop = true;
  return el;
}
const stamp = (s) => Date.parse(s + "+05:30");
function play() {
  clearTimeout(timer);
  if (!playing) return;
  const now = Date.now(),
    items = (local(key())?.items || []).filter(
      (x) =>
        urls[x.path] &&
        (!x.start || stamp(x.start) <= now) &&
        (!x.end || stamp(x.end) > now),
    );
  current = items[index++ % items.length];
  if (!current) {
    $("frame").textContent = tr(
      "Waiting for scheduled media",
      "දැන්වීම් සඳහා රැඳී සිටී",
    );
    timer = setTimeout(play, 1000);
    return;
  }
  const el = element(current.path);
  $("frame").replaceChildren(el);
  el.play?.().catch(() => {});
  const delay = Math.min(
    current.seconds * 1000,
    current.end ? stamp(current.end) - now : Infinity,
  );
  timer = setTimeout(play, Math.max(50, delay));
}
function render() {
  $("production").hidden = !db || branch() !== "Maggona";
  $("publish").textContent =
    tr("Publish to TEST", "පරීක්ෂණයට පළ කරන්න") + " · " + branch();
  $("rows").replaceChildren(
    ...draft.map((item, i) => {
      const row = document.createElement("article");
      if (urls[item.path]) row.append(element(item.path));
      for (const [field, label] of [
        ["seconds", tr("Seconds", "තත්පර")],
        ["start", tr("Start", "ආරම්භය")],
        ["end", tr("End", "අවසානය")],
      ]) {
        const l = document.createElement("label"),
          input = document.createElement("input");
        l.textContent = label;
        input.type = field === "seconds" ? "number" : "datetime-local";
        input.value = item[field];
        input.oninput = () => {
          item[field] = field === "seconds" ? Number(input.value) : input.value;
          persist();
        };
        l.append(input);
        row.append(l);
      }
      for (const [title, d] of [
        ["↑", -1],
        ["↓", 1],
        ["×", 0],
      ]) {
        const b = document.createElement("button");
        b.textContent = title;
        b.disabled = i + d < 0 || i + d >= draft.length;
        b.onclick = () => {
          draft.splice(i, 1);
          if (d) draft.splice(i + d, 0, item);
          persist();
          render();
        };
        row.append(b);
      }
      return row;
    }),
  );
}
function persist() {
  save("draft-" + branch(), draft);
}
async function list() {
  library = local("library") || [];
  if (db) {
    library = [];
    for (let offset = 0; ; offset += 100) {
      const batch = data(await bucket.list("test-v11", { limit: 100, offset }));
      library.push(...batch.map((x) => x.name).filter((p) => media.test(p)));
      if (batch.length < 100) break;
    }
    save("library", library);
  }
  $("library").replaceChildren(
    ...library.map(
      (p) => new Option(local(p) || p.slice(0, 10) + p.slice(64), p),
    ),
  );
}
async function sync() {
  if (!active || syncing || busy) return;
  if (!navigator.onLine) return status(false);
  const b = branch(),
    k = key(),
    v = revision;
  syncing = true;
  try {
    let next = local(k);
    if (db) {
      next = data(await db.rpc("nm_v11_test", { target: b }));
    }
    for (const x of next?.items || []) await cache(x.path);
    if (active && b === branch() && v === revision) {
      if (next) save(k, { ...next, time: Date.now() });
      status(true);
    }
  } catch (e) {
    status(false);
    msg(e.message);
  } finally {
    syncing = false;
  }
}
async function load() {
  revision++;
  const old = local(key());
  draft = local("draft-" + branch()) || old?.items || [];
  for (const x of [...draft, ...(old?.items || [])])
    try {
      await cache(x.path);
    } catch {}
  render();
  status(false);
  await sync();
  draft = local("draft-" + branch()) || local(key())?.items || [];
  render();
  await list();
}
function action(id, fn) {
  $(id).onclick = async () => {
    if (busy) return;
    busy = true;
    revision++;
    msg("");
    $("studio").inert = true;
    try {
      await fn();
    } catch (e) {
      msg(/failed to fetch/i.test(e.message)
        ? tr("Connection lost. Check sync before retrying.", "සම්බන්ධතාව බිඳ වැටුණා. නැවත උත්සාහයට පෙර Sync බලන්න.")
        : e.message);
    } finally {
      busy = false;
      $("studio").inert = false;
    }
  };
}
action("upload", async () => {
  const file = $("file").files[0];
  const ext = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
  }[file?.type];
  if (!ext || !file.size || file.size > 52428800)
    throw Error("JPEG, PNG, WebP, MP4 • 50 MB");
  if (ext === "mp4") await checkVideo(file);
  const digest = await hash(file),
    path = digest + "." + ext;
  if (library.some((x) => x.startsWith(digest)))
    throw Error(tr("Already uploaded", "දැනටමත් ඇත"));
  if (db)
    data(await bucket.upload("test-v11/" + path, file, { upsert: false }));
  await cache(path, file);
  save(path, file.name);
  save("library", [...library, path]);
  await list();
  $("library").value = path;
  msg(tr("Added to library", "එක් කරන ලදී"));
});
action("add", async () => {
  const path = $("library").value;
  if (!path) return;
  await cache(path);
  draft.push({ path, seconds: 10, start: "", end: "" });
  persist();
  render();
});
const playlistKey = (items) => JSON.stringify(items.map(x =>
  [x.path, x.seconds, x.start || "", x.end || ""]));
function confirmLive(count) {
  const dialog = $("confirmLive");
  $("summary").textContent = tr(
    "Replace the current Maggona screen with " + count + " TEST items?",
    "Maggona තිරයේ දැන්වීම් වෙනුවට TEST ලැයිස්තුවේ අයිතම " + count + " පෙන්වන්නද?"
  );
  dialog.returnValue = "";
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue === "send");
    dialog.showModal();
  });
}
action("promote", async () => {
  if (!active || !db || branch() !== "Maggona") throw Error("Maggona only");
  const test = data(await db.rpc("nm_v11_test", { target: "Maggona" }));
  if (!draft.length || !test.revision || playlistKey(test.items) !== playlistKey(draft))
    throw Error(tr("Publish this draft to TEST first", "මුලින් මේ ලැයිස්තුව TEST වෙත පළ කරන්න"));
  const live = data(await db.rpc("nm_promote_maggona", { candidate: null, expected_live: null }));
  if (live === test.revision) throw Error(tr("Already live", "දැනටමත් පළ කර ඇත"));
  for (const x of test.items) {
    await cache(x.path);
    if (x.path.endsWith(".mp4")) {
      const file = await (await fetch(urls[x.path])).blob();
      await checkVideo(file);
    }
  }
  if (!await confirmLive(test.items.length)) return;
  const approved = data(await db.rpc("nm_promote_maggona", {
    candidate: test.revision, expected_live: live
  }));
  if (approved !== test.revision) throw Error("Check release status");
  msg(tr("Published to Maggona • checks every 30s", "Maggona වෙත පළ කළා • තත්පර 30කට වරක් පරීක්ෂා කරයි"));
});
async function checkVideo(file) {
  // Inspect MP4 sample entry types before sending unsupported codecs to ETV.
  const view = new DataView(await file.arrayBuffer());
  const tag = i => String.fromCharCode(...new Uint8Array(view.buffer, i, 4));
  const codecs = [];
  function scan(start, end, depth) {
    if (depth > 8) throw Error("Invalid MP4");
    for (let i = start; i + 8 <= end;) {
      const type = tag(i + 4);
      let size = view.getUint32(i) || end - i, header = 8;
      if (size === 1) {
        header = 16;
        size = view.getUint32(i + 8) * 4294967296 + view.getUint32(i + 12);
      }
      if (size < header || size > end - i) throw Error("Invalid MP4");
      if (["moov","trak","mdia","minf","stbl"].includes(type))
        scan(i + header, i + size, depth + 1);
      if (type === "stsd" && size >= header + 16)
        codecs.push(tag(i + header + 12));
      i += size;
    }
  }
  scan(0, view.byteLength, 0);
  if (!codecs.some(c => ["avc1","avc3"].includes(c)) ||
      codecs.some(c => ["hvc1","hev1"].includes(c)))
    throw Error(tr("Use H.264 MP4 for ETV", "ETV සඳහා H.264 MP4 භාවිත කරන්න"));
}
action("publish", async () => {
  const old = local(key());
  if (
    draft.some(
      (x) =>
        !Number.isInteger(x.seconds) ||
        x.seconds < 1 ||
        x.seconds > 3600 ||
        (x.start && x.end && stamp(x.end) <= stamp(x.start)),
    )
  )
    throw Error(tr("Check duration and dates", "කාලය සහ දින පරීක්ෂා කරන්න"));
  if (JSON.stringify(old?.items || []) === JSON.stringify(draft))
    throw Error(tr("Already published", "දැනටමත් පළ කර ඇත"));
  for (const x of draft) await cache(x.path);
  const result = db
    ? data(
        await db.rpc("nm_v11_test", {
          target: branch(),
          playlist: draft,
          expected: old?.revision || null,
        }),
      )
    : { items: draft, revision: (old?.revision || 0) + 1 };
  save(key(), { ...result, time: Date.now() });
  status(true);
  msg(tr("Published", "පළ කරන ලදී"));
});
$("branch").onchange = () => {
  msg("");
  load().catch((e) => msg(e.message));
};
$("lang").onclick = () => {
  save("si", !local("si"));
  render();
  status(true);
};
$("full").onclick = () => $("stage").requestFullscreen?.();
$("live").onclick = () => {
  playing = true;
  save("screen", branch());
  index = 0;
  $("stage").hidden = false;
  play();
  $("full").click();
  navigator.storage?.persist?.();
};
$("exit").onclick = () => {
  playing = false;
  save("screen", null);
  clearTimeout(timer);
  $("frame").replaceChildren();
  $("stage").hidden = true;
  if (document.fullscreenElement) document.exitFullscreen();
};
const aliasKey = ns + "admin-alias";
function alias() {
  return localStorage.getItem(aliasKey) || TEST?.deviceAccount;
}
function loginForm() {
  const known = !!alias();
  $("username").value = known ? "admin" : "";
  $("username").placeholder = known ? "Username · නම" : "Email · ඊමේල්";
  $("loginHint").textContent = known
    ? "Username · admin"
    : "First sign-in · මුල් වරට Email එක භාවිත කරන්න";
  $("forget").hidden = !localStorage.getItem(aliasKey);
}
$("forget").onclick = () => {
  localStorage.removeItem(aliasKey);
  $("pass").value = "";
  loginForm();
};
loginForm();
$("logout").hidden = !db;
$("logout").onclick = async () => {
  active = false;
  await db.auth.signOut({ scope: "local" });
  await caches.delete(ns + "media");
  Object.keys(localStorage)
    .filter((k) => k.startsWith(ns) && k !== aliasKey)
    .forEach((k) => localStorage.removeItem(k));
  location.reload();
};
async function start() {
  if (db) {
    const user = data(await db.auth.getUser()).user;
    if (user?.app_metadata?.nm_display_role !== "admin") {
      await db.auth.signOut();
      throw Error("Admin required");
    }
    if (user.email && !TEST.deviceAccount)
      localStorage.setItem(aliasKey, user.email);
  }
  active = true;
  $("login").hidden = true;
  $("studio").hidden = false;
  await load();
}
$("login").onsubmit = async (e) => {
  e.preventDefault();
  const submit = $("login").querySelector("button");
  if (submit.disabled) return;
  submit.disabled = true;
  try {
    const username = $("username").value.trim().toLowerCase();
    const password = $("pass").value;
    const email = username === "admin" ? alias() : username;
    if (!email?.includes("@"))
      throw Error("Check username · පරිශීලක නම පරීක්ෂා කරන්න");
    data(await db.auth.signInWithPassword({ email, password }));
    msg("");
    await start();
  } catch (e) {
    msg(e.message);
  } finally {
    submit.disabled = false;
    $("pass").value = "";
  }
};
$("mode").textContent = db
  ? "TEST • Supabase"
  : "Local rehearsal only · මෙම උපාංගයේ පමණි";
$("login").hidden = !db;
if (local("screen")) {
  $("branch").value = local("screen");
  const resume = async () => {
    for (const x of local(key())?.items || [])
      try {
        await cache(x.path);
      } catch {}
    if (local("screen")) {
      playing = true;
      $("stage").hidden = false;
      play();
      status(false);
    }
  };
  resume();
}
if (!db) start().catch((e) => msg(e.message));
else
  db.auth.getSession().then((r) => {
    if (r.data.session) start().catch((e) => msg(e.message));
  });
setInterval(sync, 30000);
window.addEventListener("online", sync);
window.addEventListener("offline", () => status(false));
if (!window.Capacitor?.isNativePlatform?.())
  navigator.serviceWorker?.register("./sw.js");
window.nmReady = {
  sync,
  safe: () =>
    !playing &&
    !busy &&
    !syncing &&
    !$("pass").value &&
    !$("file").files.length,
  playing: () => playing,
};
