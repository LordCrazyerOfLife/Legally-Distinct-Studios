
/* NaBlooLife mod compiler: turns a .js file plus an assets folder into ONE self-contained .js mod.
 *
 *   node mod-compiler.js <mod.js> [assetsDir] [-o out.js] [--name id] [--max-kb 4096] [--minify-assets]
 *
 * Every file in assetsDir is embedded (base64) in the output. Your code runs inside a wrapper that gives it:
 *   asset("img/a.png")            -> blob: URL, ready for <img src>, Audio, CSS url(), fetch ...
 *   asset.data("img/a.png")       -> data: URL
 *   asset.text("lang/en.json")    -> decoded text
 *   asset.bytes("snd/x.mp3")      -> Uint8Array
 *   asset.blob("snd/x.mp3")       -> Blob
 *   asset.resolve(str)            -> replaces every "asset://path" inside str with its blob: URL
 *   asset.list() / asset.has(p)   -> what is embedded
 *   MOD_NAME                      -> the mod id
 * Paths use forward slashes and are relative to assetsDir. No dependencies, Node 18+.
 */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const MIME = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", ico: "image/x-icon",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", opus: "audio/ogg", flac: "audio/flac",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  json: "application/json", txt: "text/plain", csv: "text/csv", tsv: "text/tab-separated-values", html: "text/html", css: "text/css", js: "text/javascript", xml: "application/xml",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", bin: "application/octet-stream",
};

function usage(code = 1) {
  console.error(`Usage: node mod-compiler.js <mod.js> [assetsDir] [-o out.js] [--name id] [--max-kb N]
  -o, --out        output file (default: <mod>.compiled.js next to the source)
  --name           mod id used for window.__MODS__ and MOD_NAME (default: file name)
  --max-kb N       fail if the output is bigger than N KB (default: 8192)
  --no-check       skip the "node --check" syntax test of the result`);
  process.exit(code);
}

const args = process.argv.slice(2);
if (!args.length || args.includes("-h") || args.includes("--help")) usage(args.length ? 0 : 1);
const pos = [];
const opt = { out: "", name: "", maxKb: 8192, check: true };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "-o" || a === "--out") opt.out = args[++i];
  else if (a === "--name") opt.name = args[++i];
  else if (a === "--max-kb") opt.maxKb = Number(args[++i]);
  else if (a === "--no-check") opt.check = false;
  else if (a.startsWith("-")) { console.error("Unknown option " + a); usage(); }
  else pos.push(a);
}
const [src, assetsDir] = pos;
if (!src || !fs.existsSync(src) || !fs.statSync(src).isFile()) { console.error("Source .js not found: " + src); process.exit(1); }
if (assetsDir && (!fs.existsSync(assetsDir) || !fs.statSync(assetsDir).isDirectory())) { console.error("Assets folder not found: " + assetsDir); process.exit(1); }

const name = (opt.name || path.basename(src).replace(/\.js$/i, "")).replace(/[^\w.-]+/g, "-");
const out = opt.out || path.join(path.dirname(src), path.basename(src).replace(/\.js$/i, "") + ".compiled.js");

// ---- collect assets
const assets = {};
let rawBytes = 0;
function walk(dir, rel = "") {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith(".")) continue;
    const full = path.join(dir, e.name);
    const key = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) walk(full, key);
    else if (e.isFile()) {
      const buf = fs.readFileSync(full);
      const ext = e.name.split(".").pop().toLowerCase();
      assets[key] = { m: MIME[ext] || "application/octet-stream", b: buf.toString("base64") };
      rawBytes += buf.length;
    }
  }
}
if (assetsDir) walk(assetsDir);

// ---- runtime wrapper
const runtime = `
const __A = ${JSON.stringify(assets)};
const asset = (() => {
  const urls = {}, norm = (p) => String(p).replace(/^(asset:\\/\\/|\\.?\\/)/, "").replace(/\\\\/g, "/");
  const get = (p) => { const k = norm(p); if (!__A[k]) throw new Error("[${name}] missing asset: " + k); return __A[k]; };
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
  f.resolve = (s) => String(s).replace(/asset:\\/\\/([^\\s"')]+)/g, (_, p) => f(p));
  return f;
})();
const MOD_NAME = ${JSON.stringify(name)};
`;

const userCode = fs.readFileSync(src, "utf8");
const result = `/* ${name}: compiled by NaBlooLife mod compiler (${Object.keys(assets).length} asset(s), ${(rawBytes / 1024).toFixed(1)} KB raw). Source: ${path.basename(src)} */
(function () {
  "use strict";
  ${runtime.trim().split("\n").join("\n  ")}
  (window.__MODS__ = window.__MODS__ || {})[MOD_NAME] = { assets: asset.list() };
  window.__MOD_ASSETS__ = window.__MOD_ASSETS__ || {};
  window.__MOD_ASSETS__[MOD_NAME] = asset;
  // ---- your code ----
  (function (asset, MOD_NAME) {
${userCode}
  })(asset, MOD_NAME);
})();
`;

fs.writeFileSync(out, result);
const kb = Buffer.byteLength(result) / 1024;
console.log(`Compiled ${path.basename(src)} + ${Object.keys(assets).length} asset(s)`);
for (const [k, v] of Object.entries(assets)) console.log(`  ${k}  ${(v.b.length * 0.75 / 1024).toFixed(1)} KB  ${v.m}`);
console.log(`Output: ${out}  (${kb.toFixed(1)} KB)`);
if (kb > 1024) console.warn(`Warning: ${(kb / 1024).toFixed(1)} MB is big. Large mods slow the game's loading, so compress images, audio and video first.`);
if (kb > opt.maxKb) { console.error(`Too big: ${kb.toFixed(0)} KB is over the --max-kb limit of ${opt.maxKb} KB.`); fs.unlinkSync(out); process.exit(2); }
if (opt.check) {
  const r = spawnSync(process.execPath, ["--check", out], { encoding: "utf8" });
  if (r.status !== 0) { console.error("Syntax error in the compiled mod:\n" + (r.stderr || "")); process.exit(3); }
  console.log("Syntax check: ok");
}
