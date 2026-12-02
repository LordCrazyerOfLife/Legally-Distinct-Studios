/*! Compiled Mod Loader (compiled-mod-loader.js): Main Menu > Compiled Mods.
 *  A separate mod loader, modelled on Custom Mod Sources, built for mods made with the Mod Compiler
 *  (a single .js with its assets embedded). It does not need modsources.js, modloader.js or mods.js.
 *
 *  - Add one or many compiled .js files from this device. They are kept in the browser's IndexedDB
 *    (not localStorage), so mods with big assets fit, and they are read again on every launch.
 *  - Each mod has an on/off switch. Enabled mods start on every launch as a <script> tag from a blob: URL.
 *  - A mod can switch itself off cleanly by calling, at the top level of its file:
 *        COMPILED_MODS.register({ on() { ... }, off() { ... } });
 *    Mods that don't register get the automatic off switch from mod-switch.js when it is loaded
 *    (timers, listeners and new elements are paused or hidden); without it a reload is needed.
 *  - Assets are preloaded: right after a mod loads, its embedded assets are decoded and warmed in the
 *    background (blob URLs built, images decoded, audio/video buffered) so nothing hitches on first use.
 *    This needs a mod built with the current Mod Compiler (it provides asset.preload()).
 *  - The list shows the asset count and size read from the compiled file's header.
 *
 *  Safety: a compiled mod runs with full access to the page and your save, like any other mod, and nothing
 *  here reviews it. Only add mods you made or trust. Files are read on this device and are not uploaded. */
(() => {
  "use strict";
  if (window.COMPILED_MODS) return;

  const DB = "nabloo-compiled-mods";
  const STORE = "mods";
  const hasSwitch = () => typeof window.MOD_SWITCH === "object" && window.MOD_SWITCH;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const kb = (n) => (n / 1024 >= 1024 ? (n / 1048576).toFixed(2) + " MB" : (n / 1024).toFixed(1) + " KB");
  const note = (t, m) => (typeof notice === "function" ? notice(t, m, null, true) : console.log("[compiled-mods]", t, m));

  // ------------------------------------------------------------ storage (IndexedDB)
  let dbp = null;
  const db = () =>
    dbp ||
    (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode);
      const out = fn(t.objectStore(STORE));
      t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  };
  const all = () => tx("readonly", (s) => s.getAll()).then((l) => (l || []).sort((a, b) => a.added - b.added));
  const put = (m) => tx("readwrite", (s) => s.put(m));
  const del = (id) => tx("readwrite", (s) => s.delete(id));

  // ------------------------------------------------------------ running mods
  const urls = new Map(); // id -> blob url
  const started = new Set();
  const hooks = new Map(); // id -> { on, off, active }
  let cache = []; // last loaded list (for the UI)

  const newId = () => "cm:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function urlFor(m) {
    let u = urls.get(m.id);
    if (!u) {
      const pre = `window.COMPILED_MODS&&COMPILED_MODS._begin(${JSON.stringify(m.id)});`;
      u = URL.createObjectURL(new Blob([pre, m.code], { type: "text/javascript" }));
      urls.set(m.id, u);
    }
    return u;
  }

  function start(m) {
    if (started.has(m.id)) return true;
    started.add(m.id);
    const src = urlFor(m);
    if (hasSwitch()) MOD_SWITCH.watch(src, m.id);
    const el = document.createElement("script");
    el.src = src;
    el.async = false;
    el.onload = () => {
      hasSwitch() && MOD_SWITCH.end(m.id);
      preload(m);
    };
    el.onerror = () => {
      hasSwitch() && MOD_SWITCH.end(m.id);
      console.warn("[compiled-mods] failed to run", m.name);
    };
    document.head.append(el);
    return true;
  }

  // Warm a mod's embedded assets right after it loads (blob URLs built, images decoded, audio and video
  // buffered) so the first time the mod shows them nothing has to be decoded on the spot.
  const preloaded = new Set();
  function preload(m) {
    if (preloaded.has(m.id)) return;
    const run = () => {
      try {
        const A = window.__MOD_ASSETS__ && window.__MOD_ASSETS__[m.name];
        if (!A || typeof A.preload !== "function") return; // plain .js, or compiled by an older compiler
        preloaded.add(m.id);
        A.preload()
          .then((n) => console.log(`[compiled-mods] preloaded ${n} asset(s) for ${m.name}`))
          .catch((e) => console.warn("[compiled-mods] preload failed", m.name, e));
      } catch (e) {
        console.warn("[compiled-mods] preload", m.name, e);
      }
    };
    typeof requestIdleCallback === "function" ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 50);
  }

  function register(mod) {
    const src = document.currentScript && document.currentScript.src;
    const id = [...urls].find(([, u]) => u === src)?.[0];
    if (!id || !mod || typeof mod.on !== "function" || typeof mod.off !== "function") {
      console.warn("[compiled-mods] register() needs on() and off(), called at the top level of the mod file");
      return false;
    }
    hooks.set(id, { on: () => mod.on(), off: () => mod.off(), active: false });
    hasSwitch() && MOD_SWITCH.ignore(id);
    const m = cache.find((x) => x.id === id);
    if (!m || m.on) setActive(id, true);
    return true;
  }

  function setActive(id, active) {
    const h = hooks.get(id);
    if (!h) return false;
    if (h.active === active) return true;
    try {
      active ? h.on() : h.off();
      h.active = active;
      return true;
    } catch (e) {
      console.warn("[compiled-mods] on()/off() failed", e);
      return false;
    }
  }

  // returns "on", "off", "auto" (switched off automatically), "reload" or "failed"
  async function toggle(id, on) {
    const m = cache.find((x) => x.id === id);
    if (!m) return "failed";
    m.on = on;
    await put(m);
    if (on) {
      if (hooks.has(id)) return setActive(id, true) ? "on" : "failed";
      if (!started.has(id)) return start(m) ? "on" : "failed";
      if (hasSwitch()) MOD_SWITCH.set(id, true);
      return "on";
    }
    if (hooks.has(id)) return setActive(id, false) ? "off" : "reload";
    if (!started.has(id)) return "off";
    if (hasSwitch()) {
      MOD_SWITCH.set(id, false);
      return "auto";
    }
    return "reload";
  }

  async function remove(id) {
    const r = await toggle(id, false);
    await del(id);
    cache = cache.filter((x) => x.id !== id);
    hooks.delete(id);
    return r;
  }

  // ------------------------------------------------------------ reading a compiled file
  function describe(file, code) {
    // header written by the Mod Compiler: /* name: compiled by ... (N asset(s), X raw). */
    const h = /^\s*\/\*\s*([^\s:]+):\s*compiled by[^(]*\((\d+) asset\(s\),\s*([^)]*?) raw\)/.exec(code.slice(0, 600));
    const base = (file.name || "mod").replace(/\.compiled\.js$/i, "").replace(/\.js$/i, "");
    return { name: h ? h[1] : base, assets: h ? Number(h[2]) : 0, raw: h ? h[3] : "", compiled: !!h };
  }

  const readText = (f) => f.text();

  async function addFiles(files) {
    const js = files.filter((f) => /\.js$/i.test(f.name) || f.type === "text/javascript");
    if (!js.length) return note("No .js files", "Pick one or more compiled .js files.");
    if (!confirm(`This will run ${js.length === 1 ? "that JavaScript" : "those " + js.length + " files"} automatically every time you play, with no sandboxing or review. Only add mods you made or trust. Continue?`)) return;
    let added = 0;
    for (const f of js) {
      try {
        const code = await readText(f);
        if (!code.trim()) continue;
        const d = describe(f, code);
        const m = { id: newId(), name: d.name, file: f.name, code, size: new Blob([code]).size, assets: d.assets, raw: d.raw, compiled: d.compiled, on: true, added: Date.now() + added };
        await put(m);
        cache.push(m);
        start(m);
        added++;
      } catch (e) {
        console.warn("[compiled-mods] couldn't add", f.name, e);
      }
    }
    open();
    note(added ? "Added" : "Nothing added", added ? `${added} compiled mod(s) were saved and started. If nothing changes, a file may have an error or need a reload.` : "Couldn't read those files.");
  }

  // ------------------------------------------------------------ UI
  const statusText = (m) => (m.on ? "Enabled" : hooks.get(m.id)?.active ? "Off after reload" : "Disabled");
  const detail = (m) => (m.compiled ? `${m.assets} asset(s)${preloaded.has(m.id) ? " preloaded" : ""} · ${kb(m.size)}` : `plain .js · ${kb(m.size)}`);

  function css() {
    if (document.getElementById("cmCss")) return;
    const st = document.createElement("style");
    st.id = "cmCss";
    st.textContent =
      "#sList .row.cm-note{height:auto;min-height:0;padding-top:10px;padding-bottom:10px;cursor:default}" +
      "#sList .row.cm-note .t span{font-size:13px;font-weight:600;white-space:normal;opacity:.85}" +
      ".cm-del{padding:6px 10px;font-weight:800;opacity:.7;font-size:20px}" +
      ".cm-tick{flex:none;width:30px;height:30px;margin-left:6px;border-radius:8px;border:2px solid rgba(128,128,128,.6);display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff}" +
      ".cm-tick.on{background:var(--green);border-color:var(--green)}";
    document.head.appendChild(st);
  }

  function box(on) {
    return typeof modBox === "function" ? `<img class="ck" src="${modBox(on)}">` : `<span class="cm-tick${on ? " on" : ""}">${on ? "&#10003;" : ""}</span>`;
  }

  async function open() {
    css();
    if (typeof play === "function") play("choice");
    sTitle.textContent = "COMPILED MODS";
    if (typeof sSub !== "undefined" && sSub && sSub.style) sSub.style.display = "none";
    sBack.innerHTML = typeof BACK_ICON !== "undefined" ? BACK_ICON : "&larr;";
    sBack.onclick = () => openMainMenu();
    try {
      cache = await all();
    } catch (e) {
      console.warn("[compiled-mods] storage", e);
    }
    const list = cache;
    const row = (m) =>
      `<div class="row" data-cm="${esc(m.id)}"><img src="emoji/1f4e6.png" alt="" style="object-fit:contain"><div class="t"><b>${esc(m.name)}</b>` +
      `<span>${statusText(m)} · ${esc(detail(m))}</span></div><span class="cm-del" data-cm-del="${esc(m.id)}">&times;</span>${box(m.on)}</div>`;
    sList.innerHTML =
      '<div class="sec">Your compiled mods</div>' +
      (list.length ? list.map(row).join("") : '<div class="row dis"><div class="t"><b>No compiled mods yet</b><span>Add one below</span></div></div>') +
      '<div class="row" id="cmPick"><img src="emoji/2795.png" onerror="this.src=\'ui/gear.png\'" alt="" style="object-fit:contain"><div class="t"><b>Add compiled mods</b><span>Pick one or more .js files from this device</span></div></div>' +
      '<div class="row dis cm-note"><div class="t"><span>Made with the Mod Compiler: one .js with its assets inside. They are stored in this browser, start on every launch while switched on, and can be switched off without a reload when the mod supports it.</span></div></div>';
    sList.scrollTop = 0;

    sList.querySelectorAll("[data-cm]").forEach((el) => {
      el.onclick = async (ev) => {
        if (ev.target.closest("[data-cm-del]")) return;
        if (typeof play === "function") play("choice");
        const m = cache.find((x) => x.id === el.dataset.cm);
        if (!m) return;
        const now = !m.on;
        const r = await toggle(m.id, now);
        const ck = el.querySelector(".ck");
        if (ck && typeof modBox === "function") ck.src = modBox(now);
        const tk = el.querySelector(".cm-tick");
        if (tk) (tk.className = "cm-tick" + (now ? " on" : "")), (tk.innerHTML = now ? "&#10003;" : "");
        const sp = el.querySelector(".t span");
        if (sp) sp.textContent = `${statusText(m)} · ${detail(m)}`;
        const label = esc(m.name);
        note(now ? "Mod enabled" : "Mod disabled", {
          on: `${label} is on.`,
          off: `${label} is off.`,
          auto: `${label} is off. Changes it made to your save or things already on screen stay until you reload.`,
          reload: `${label} can't switch itself off without a reload, so it may keep running until you reload the game.`,
          failed: `${label} couldn't be started. Try reloading the game.`,
        }[r]);
      };
    });
    sList.querySelectorAll("[data-cm-del]").forEach((el) => {
      el.onclick = async (ev) => {
        ev.stopPropagation();
        const m = cache.find((x) => x.id === el.dataset.cmDel);
        if (!m || !confirm(`Remove "${m.name}" from your compiled mods?`)) return;
        const r = await remove(m.id);
        await open();
        if (r === "auto" || r === "reload") note("Mod removed", `${esc(m.name)} was removed. Reload to clear anything it left behind.`);
      };
    });
    const pk = document.getElementById("cmPick");
    if (pk) pk.onclick = pickFiles;
    screen.classList.add("open");
  }

  function pickFiles() {
    // no "accept" filter: some Android pickers grey out .js files when one is set
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.style.display = "none";
    i.onchange = () => {
      const fs = Array.from(i.files || []);
      i.remove();
      if (fs.length) addFiles(fs);
    };
    document.body.appendChild(i);
    i.click(); // must run straight from the tap
  }

  // ------------------------------------------------------------ Main Menu row
  function hookMenu() {
    const orig = openMainMenu;
    openMainMenu = function () {
      const r = orig.apply(this, arguments);
      try {
        if (!document.getElementById("flCompiledMods")) {
          if (window.MOD_SWITCH && typeof MOD_SWITCH.menuRow === "function") {
            // same "Mods" section at the top of the Main Menu as Mod Loader, Content Packs and Custom Mod Sources
            MOD_SWITCH.menuRow("flCompiledMods", 4, "Compiled Mods", "Load and switch compiled mods", open);
            const im = document.querySelector("#flCompiledMods img");
            if (im) (im.src = "emoji/1f4e6.png"), (im.style.objectFit = "contain");
          } else {
            const html = `<div class="row mm" id="flCompiledMods"><img src="emoji/1f4e6.png" alt="" style="object-fit:contain"><div class="t"><b>Compiled Mods</b><span>Load and switch compiled mods</span></div>${typeof CHEV !== "undefined" ? CHEV : ""}</div>`;
            const foot = sList.querySelector(".mm-foot");
            if (foot) foot.insertAdjacentHTML("beforebegin", html);
            else sList.insertAdjacentHTML("beforeend", html);
            document.getElementById("flCompiledMods").onclick = open;
          }
        }
      } catch (e) {
        console.warn("[compiled-mods] menu", e);
      }
      return r;
    };
  }

  async function boot() {
    if (typeof openMainMenu !== "function" || typeof sList === "undefined" || !sList || typeof sTitle === "undefined" || typeof screen === "undefined" || !document.querySelector(".phone")) return setTimeout(boot, 80);
    hookMenu();
    try {
      cache = await all();
      cache.forEach((m) => m.on && start(m)); // every enabled mod starts on launch
    } catch (e) {
      console.warn("[compiled-mods] couldn't load saved mods", e);
    }
    console.log("[compiled-mods] loaded", cache.length, "mod(s)");
  }

  window.COMPILED_MODS = {
    register,
    _begin: (id) => hasSwitch() && MOD_SWITCH.begin(id),
    open,
    list: () => cache.slice(),
    preload: (id) => { const m = cache.find((x) => x.id === id); m && preload(m); },
    toggle,
    remove,
    add: addFiles,
  };
  boot();
})();
