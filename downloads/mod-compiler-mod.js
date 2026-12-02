/* [mod] Mod Compiler (mod-compiler-mod.js): Main Menu > Mod Compiler.
 * Pick a .js mod and any assets (images, sounds, video, json, fonts...) and it builds ONE self-contained .js file
 * with the assets embedded as base64, then downloads it. Same output as mod-compiler.js on the command line.
 * Inside the compiled mod your code gets: asset(path) -> blob: URL, asset.data(), asset.text(), asset.bytes(),
 * asset.blob(), asset.resolve("...asset://x..."), asset.has(), asset.list() and MOD_NAME. */
(() => {
  "use strict";
  if (window.FL_MODCOMP) return;

  const MIME = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", ico: "image/x-icon",
    mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", opus: "audio/ogg", flac: "audio/flac",
    mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
    json: "application/json", txt: "text/plain", csv: "text/csv", tsv: "text/tab-separated-values", html: "text/html", css: "text/css", js: "text/javascript", xml: "application/xml",
    woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", bin: "application/octet-stream",
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const kb = (n) => (n / 1024 >= 1024 ? (n / 1048576).toFixed(2) + " MB" : (n / 1024).toFixed(1) + " KB");

  // ------------------------------------------------------------ the compiler (pure: usable from the console too)
  // build({ name, code, files: [{ path, mime, b64 }] }) -> compiled source string
  function build({ name, code, files = [] }) {
    const id = String(name || "mod").replace(/[^\w.-]+/g, "-") || "mod";
    const assets = {};
    let raw = 0;
    for (const f of files) {
      assets[f.path] = { m: f.mime, b: f.b64 };
      raw += Math.floor((f.b64.length * 3) / 4);
    }
    const runtime = String.raw`const __A = ${JSON.stringify(assets)};
const asset = (() => {
  const urls = {}, norm = (p) => String(p).replace(/^(asset:\/\/|\.?\/)/, "").replace(/\\/g, "/");
  const get = (p) => { const k = norm(p); if (!__A[k]) throw new Error("[${id}] missing asset: " + k); return __A[k]; };
  const bytes = (p) => Uint8Array.from(atob(get(p).b), (c) => c.charCodeAt(0));
  const blob = (p) => new Blob([bytes(p)], { type: get(p).m });
  const f = (p) => urls[norm(p)] || (urls[norm(p)] = URL.createObjectURL(blob(p)));
  f.data = (p) => "data:" + get(p).m + ";base64," + get(p).b;
  f.text = (p) => new TextDecoder().decode(bytes(p));
  f.bytes = bytes;
  f.blob = blob;
  f.has = (p) => !!__A[norm(p)];
  f.list = () => Object.keys(__A);
  const warm = [];
  f.preload = () => {
    const jobs = [];
    for (const k of Object.keys(__A)) {
      let u; try { u = f(k); } catch (e) { continue; }
      const m = __A[k].m;
      if (m.indexOf("image/") === 0) { const i = new Image(); i.src = u; warm.push(i); jobs.push(i.decode ? i.decode().catch(function () {}) : Promise.resolve()); }
      else if (m.indexOf("audio/") === 0 || m.indexOf("video/") === 0) { const e = document.createElement(m.indexOf("audio/") === 0 ? "audio" : "video"); e.preload = "auto"; e.muted = true; e.src = u; try { e.load(); } catch (x) {} warm.push(e); }
    }
    return Promise.all(jobs).then(function () { return Object.keys(__A).length; });
  };
  f.resolve = (s) => String(s).replace(/asset:\/\/([^\s"')]+)/g, (_, p) => f(p));
  return f;
})();
const MOD_NAME = ${JSON.stringify(id)};`;
    return `/* ${id}: compiled by NaBlooLife Mod Compiler (${files.length} asset(s), ${kb(raw)} raw). */
(function () {
  "use strict";
  ${runtime.split("\n").join("\n  ")}
  (window.__MODS__ = window.__MODS__ || {})[MOD_NAME] = { assets: asset.list() };
  window.__MOD_ASSETS__ = window.__MOD_ASSETS__ || {};
  window.__MOD_ASSETS__[MOD_NAME] = asset;
  // ---- your code ----
  (function (asset, MOD_NAME) {
${code}
  })(asset, MOD_NAME);
})();
`;
  }

  // parse-only syntax check (nothing is run)
  function check(src) {
    try {
      new Function(src);
      return null;
    } catch (e) {
      return String(e && e.message || e);
    }
  }

  const readB64 = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(",")[1] || "");
      r.onerror = () => rej(r.error);
      r.readAsDataURL(file);
    });

  // ------------------------------------------------------------ UI
  let jsFile = null;
  const assets = new Map(); // path -> File
  let modName = "";
  let last = null; // { text, name, size, err }

  function css() {
    if (document.getElementById("mcCss")) return;
    const st = document.createElement("style");
    st.id = "mcCss";
    st.textContent =
      "#sList .row.mc-f{display:block;height:auto;cursor:default;padding:10px 14px 12px}" +
      "#sList .row.mc-f .t{padding-right:0}#sList .row.mc-f .t b{margin-bottom:5px;font-size:14px}" +
      ".mc-f input{width:100%;box-sizing:border-box;padding:10px 11px;border:1px solid rgba(128,128,128,.5);border-radius:10px;font:inherit;font-size:16px;background:rgba(128,128,128,.1);color:#222}" +
      ".phone.dark .mc-f input{color:#eceef1;background:#1a1b1e}" +
      "#sList .row.mc-go{justify-content:center;height:56px;background:var(--green);border-bottom-color:var(--green-dark)}" +
      "#sList .row.mc-go .t{flex:none;padding:0;text-align:center}#sList .row.mc-go .t b{color:#fff}" +
      "#sList .row.mc-go.dis{opacity:.5}" +
      "#sList .row.mc-note{height:auto;min-height:0;padding-top:10px;padding-bottom:10px;cursor:default}" +
      "#sList .row.mc-note .t span{font-size:13px;font-weight:600;white-space:normal;opacity:.85}" +
      ".mc-x{flex:none;font:inherit;font-size:13px;font-weight:800;padding:8px 12px;border-radius:9px;border:0;background:var(--red);color:#fff;cursor:pointer}";
    document.head.appendChild(st);
  }

  function pick(opts, cb) {
    const i = document.createElement("input");
    i.type = "file";
    if (opts.accept) i.accept = opts.accept;
    if (opts.multiple) i.multiple = true;
    if (opts.dir) i.setAttribute("webkitdirectory", "");
    i.style.display = "none";
    i.onchange = () => {
      cb(Array.from(i.files || []));
      i.remove();
    };
    document.body.appendChild(i);
    i.click();
  }

  function show() {
    css();
    const total = [...assets.values()].reduce((n, f) => n + f.size, 0);
    const rows = [...assets.entries()]
      .map(
        ([p, f]) =>
          `<div class="row sm"><div class="t"><b>${esc(p)}</b><span>${kb(f.size)} · ${esc(MIME[p.split(".").pop().toLowerCase()] || "binary")}</span></div><button class="mc-x" data-mc="rm" data-p="${esc(p)}">Remove</button></div>`,
      )
      .join("");
    const ready = !!jsFile;
    const res = last
      ? `<div class="sec">Result</div><div class="row sm"><div class="t"><b>${esc(last.name)}</b><span>${last.err ? esc("Syntax error: " + last.err) : kb(last.size) + " · syntax ok"}</span></div></div>` +
        (last.err
          ? ""
          : `<div class="row" data-mc="dl"><div class="t"><b>Download ${esc(last.name)}</b><span>Saves to your Downloads folder</span></div></div>` +
            `<div class="row" data-mc="share"><div class="t"><b>Share / save as...</b><span>Pick where to save it (or send it to another app)</span></div></div>` +
            `<div class="row" data-mc="copy"><div class="t"><b>Copy the code</b><span>Puts the whole mod on your clipboard</span></div></div>` +
            `<div class="row" data-mc="run"><div class="t"><b>Run it in the game now</b><span>Loads the compiled mod right away to test it</span></div></div>`)
      : "";
    sTitle.textContent = "MOD COMPILER";
    if (typeof sSub !== "undefined" && sSub && sSub.style) sSub.style.display = "none";
    sBack.innerHTML = typeof BACK_ICON !== "undefined" ? BACK_ICON : "&larr;";
    sBack.onclick = () => openMainMenu();
    sList.innerHTML =
      '<div class="sec">1. Your mod</div>' +
      (jsFile
        ? `<div class="row sm"><div class="t"><b>${esc(jsFile.name)}</b><span>${kb(jsFile.size)}</span></div><button class="mc-x" data-mc="rmjs">Remove</button></div>`
        : "") +
      `<div class="row" data-mc="pickjs"><div class="t"><b>${jsFile ? "Choose a different .js" : "Choose the .js file"}</b><span>The mod's source code</span></div></div>` +
      '<div class="sec">2. Assets</div>' +
      (rows || '<div class="row dis"><div class="t"><b>No assets yet</b><span>Optional: images, sounds, video, json...</span></div></div>') +
      `<div class="row" data-mc="pickfiles"><div class="t"><b>Add asset files</b><span>Pick one or many files</span></div></div>` +
      `<div class="row" data-mc="pickdir"><div class="t"><b>Add an assets folder</b><span>Keeps the folder structure (needs a browser that supports folders)</span></div></div>` +
      (assets.size ? `<div class="row dis mc-note"><div class="t"><span>${assets.size} file(s), ${kb(total)} raw. Base64 adds about a third.</span></div></div>` : "") +
      '<div class="sec">3. Build</div>' +
      `<div class="row mc-f"><div class="t"><b>Mod name</b><input id="mcName" maxlength="40" autocomplete="off" placeholder="${esc(jsFile ? jsFile.name.replace(/\.js$/i, "") : "my-mod")}" value="${esc(modName)}"></div></div>` +
      `<div class="row mc-go${ready ? "" : " dis"}" data-mc="build"><div class="t"><b>Compile and download</b></div></div>` +
      res +
      '<div class="row dis mc-note"><div class="t"><span>In the compiled mod use asset("img/a.png") for a blob: URL, or asset.text / asset.data / asset.bytes / asset.blob. Load the result as a custom mod.</span></div></div>';
    sList.scrollTop = 0;
    const nm = document.getElementById("mcName");
    if (nm) nm.oninput = () => (modName = nm.value);
    sList.querySelectorAll("[data-mc]").forEach((el) => (el.onclick = () => act(el.dataset.mc, el.dataset.p)));
    screen.classList.add("open");
  }

  const note = (t, m) => (typeof notice === "function" ? notice(t, m, null, true) : alert(t + ": " + m));

  function download(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function doBuild() {
    if (!jsFile) return note("No mod", "Choose the .js file first.");
    note("Compiling", "Reading your files...");
    try {
      const code = await jsFile.text();
      const files = [];
      for (const [path, f] of assets) files.push({ path, mime: MIME[path.split(".").pop().toLowerCase()] || f.type || "application/octet-stream", b64: await readB64(f) });
      const name = (modName.trim() || jsFile.name.replace(/\.js$/i, "")).replace(/[^\w.-]+/g, "-");
      const text = build({ name, code, files });
      const err = check(text);
      const out = name + ".compiled.js";
      last = { text, name: out, size: new Blob([text]).size, err };
      if (!err) download(text, out);
      show();
      if (!err && last.size > 8 * 1048576) note("Big file", "Over 8 MB: large mods slow the game's loading. Compress the assets first.");
    } catch (e) {
      console.warn("[mod-compiler]", e);
      note("Failed", String((e && e.message) || e));
    }
  }

  async function share() {
    if (!last || last.err) return;
    try {
      const file = new File([last.text], last.name, { type: "text/javascript" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title: last.name });
      if (window.showSaveFilePicker) {
        const h = await showSaveFilePicker({ suggestedName: last.name, types: [{ description: "JavaScript", accept: { "text/javascript": [".js"] } }] });
        const w = await h.createWritable();
        await w.write(last.text);
        await w.close();
        return note("Saved", last.name + " was saved.");
      }
      window.open(URL.createObjectURL(new Blob([last.text], { type: "text/javascript" })), "_blank");
      note("Opened", "Your browser can't share files, so the code opened in a new tab. Use its menu to save the page.");
    } catch (e) {
      if (e && e.name !== "AbortError") note("Couldn't share", String(e.message || e));
    }
  }
  async function copy() {
    if (!last || last.err) return;
    try {
      await navigator.clipboard.writeText(last.text);
      note("Copied", `${last.name} (${kb(last.size)}) is on your clipboard.`);
    } catch {
      note("Couldn't copy", "The browser blocked the clipboard. Use Download instead.");
    }
  }
  function runNow() {
    if (!last || last.err) return;
    const url = URL.createObjectURL(new Blob([last.text], { type: "text/javascript" }));
    const sc = document.createElement("script");
    sc.src = url;
    sc.onload = () => note("Running", last.name + " was loaded into the game. Reload the page to unload it.");
    sc.onerror = () => note("Failed to run", "The browser refused to load the compiled mod.");
    document.head.appendChild(sc);
  }

  function act(a, p) {
    if (a === "pickjs") return pick({ accept: ".js,text/javascript" }, ([f]) => f && ((jsFile = f), show()));
    if (a === "rmjs") return (jsFile = null), (last = null), show();
    if (a === "pickfiles")
      return pick({ multiple: true }, (fs) => {
        for (const f of fs) assets.set(f.name, f);
        last = null;
        show();
      });
    if (a === "pickdir")
      return pick({ dir: true }, (fs) => {
        for (const f of fs) {
          const rel = f.webkitRelativePath || f.name;
          assets.set(rel.includes("/") ? rel.split("/").slice(1).join("/") : rel, f);
        }
        last = null;
        show();
      });
    if (a === "rm") return assets.delete(p), (last = null), show();
    if (a === "build") return doBuild();
    if (a === "dl") return last && !last.err && (download(last.text, last.name), note("Downloading", last.name + " is being saved to your Downloads folder."));
    if (a === "share") return share();
    if (a === "copy") return copy();
    if (a === "run") return runNow();
  }

  // ------------------------------------------------------------ Main Menu row
  function hookMenu() {
    const orig = openMainMenu;
    openMainMenu = function () {
      const r = orig.apply(this, arguments);
      try {
        if (!document.getElementById("flModComp")) {
          const go = () => {
            if (typeof play === "function") play("choice");
            show();
          };
          if (window.MOD_SWITCH && typeof MOD_SWITCH.menuRow === "function") {
            // same "Mods" section at the top of the Main Menu as Mod Loader, Content Packs and Custom Mod Sources
            MOD_SWITCH.menuRow("flModComp", 5, "Mod Compiler", "Bundle a .js and its assets into one mod", go);
            const im = document.querySelector("#flModComp img");
            if (im) (im.src = "emoji/1f528.png"), (im.style.objectFit = "contain");
          } else {
            const html = `<div class="row mm" id="flModComp"><img src="emoji/1f528.png" onerror="this.src='ui/gear.png'" alt="" style="object-fit:contain"><div class="t"><b>Mod Compiler</b><span>Bundle a .js and its assets into one mod</span></div>${typeof CHEV !== "undefined" ? CHEV : ""}</div>`;
            const foot = sList.querySelector(".mm-foot");
            if (foot) foot.insertAdjacentHTML("beforebegin", html);
            else sList.insertAdjacentHTML("beforeend", html);
            document.getElementById("flModComp").onclick = go;
          }
        }
      } catch (e) {
        console.warn("[mod-compiler] menu", e);
      }
      return r;
    };
  }

  function boot() {
    if (typeof openMainMenu !== "function" || typeof sList === "undefined" || typeof sTitle === "undefined" || typeof screen === "undefined") return setTimeout(boot, 150);
    hookMenu();
    console.log("[mod-compiler] loaded");
  }

  window.FL_MODCOMP = { build, check, open: show };
  boot();
})();
