// Builds the LDS site into ./site  (node build.mjs).  Docs pages come from src/*.md; checksums from site/downloads.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { marked } from "marked";

const REPO = "https://github.com/LordCrazyerOfLife/NaBlooLife-Overhaul";
const LINKS = {
  web: "https://nabloolife.com",
  actions: `${REPO}/actions`,
  apkRuns: `${REPO}/actions/workflows/build-apk.yml`,
  ipaRuns: `${REPO}/actions/workflows/build-ipa.yml`,
  repo: REPO,
  apiRepo: "https://github.com/LordCrazyerOfLife/NaBlooLife-Modding-API",
  reddit: "https://www.reddit.com/r/NaBlooLife/",
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

const DOWNLOADS = [
  { file: "nabloo-mod-api.standalone.js", name: "Modding API", tag: "Start here", text: "The NABLOO API as a mod file. Add it first in Main Menu → Mods → Custom Mod Sources, then add your own mods." },
  { file: "mod-compiler.js", name: "Mod Compiler (command line)", text: "Node script: packs a mod .js and an assets folder into one self-contained file. Needs Node 18+." },
  { file: "mod-compiler-mod.js", name: "Mod Compiler (in-game)", text: "The same compiler as a mod. Pick files on your phone and download or run the compiled result." },
  { file: "compiled-mod-loader.js", name: "Compiled Mod Loader", text: "Loads compiled mods from IndexedDB (big assets welcome) and preloads their assets." },
  { file: "nabloo-api-examples.zip", name: "API tutorial mods", text: "Seven tutorial mods that match the docs, plus a compact example." },
];

const nav = (page) => {
  const item = (href, label, key) => `<a href="${href}"${page === key ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<header class="top"><a class="brand" href="/"><img src="/assets/lds-mark.png" alt="">LDS <small>Legally Distinct Studios</small></a>
<nav>${item("/", "Home", "home")}${item("/downloads.html", "Downloads", "dl")}${item("/docs/", "API docs", "docs")}${item("/docs/compiler.html", "Compiler", "comp")}</nav></header>`;
};
const foot = `<footer>Legally Distinct Studios · NaBlooLife dev hub · <a href="${LINKS.repo}">Game repo</a> · <a href="${LINKS.apiRepo}">API repo</a> · Mods run with full access to the page: only load code you trust.</footer>`;
const page = ({ title, key, body, wide }) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)} · LDS</title><meta name="theme-color" content="#000000"><link rel="icon" href="/assets/lds-mark.png"><link rel="apple-touch-icon" href="/assets/lds-mark.png"><link rel="stylesheet" href="/assets/site.css"></head>
<body>${nav(key)}<main class="${wide ? "wide" : ""}">${body}</main>${foot}<script src="/assets/site.js"></script></body></html>`;

// ---------------------------------------------------------------- home
const home = `
<section class="hero"><img class="logo" src="/assets/lds-logo.png" alt="Legally Distinct Studios">
<h1>NaBlooLife dev hub</h1><p class="lead">Play the game, install the app, and grab everything you need to build mods.</p></section>

<section><h2>Play or install</h2>
<div class="cards">
<a class="card play" href="${LINKS.web}"><span class="ic">🌐</span><h3>Web version</h3><p>Opens in any browser, nothing to install. Add it to your home screen to use it like an app.</p><span class="go">Open nabloolife.com →</span></a>
<div class="card" data-os="android"><span class="ic">🤖</span><h3>Android APK</h3><p>Built from the latest <code>main</code> on every push, signed with the permanent key so it updates in place.</p>
<ol class="steps"><li>Open the latest successful run.</li><li>Download <b>NaBlooLife-apk</b> from <i>Artifacts</i> (needs a GitHub login) and unzip it.</li><li>Open <code>NaBlooLife.apk</code> and allow installs from your browser or file manager.</li></ol>
<a class="btn" href="${LINKS.apkRuns}">Latest APK builds →</a></div>
<div class="card" data-os="ios"><span class="ic">🍎</span><h3>iOS IPA</h3><p>An <b>unsigned</b> IPA. iOS only runs it after it is signed with your Apple ID, which these tools do for you.</p>
<ol class="steps"><li>Open the latest successful run and download <b>NaBlooLife-ios-unsigned</b>.</li><li>Install it with <a href="https://sideloadly.io">Sideloadly</a>, <a href="https://altstore.io">AltStore</a> or TrollStore.</li><li>Free Apple IDs need re-signing every 7 days.</li></ol>
<a class="btn" href="${LINKS.ipaRuns}">Latest IPA builds →</a></div>
</div>
<p class="note">Artifacts are kept for 30 days. If a build is older, run the workflow again from the Actions tab (<i>Run workflow</i>).</p></section>

<section><h2>Build mods</h2>
<div class="cards">
<a class="card" href="/docs/"><span class="ic">📘</span><h3>API docs</h3><p>Tutorials and a full reference for <code>NABLOO</code>: events, menus, life events, settings, stats, boolean states and more.</p><span class="go">Read the docs →</span></a>
<a class="card" href="/downloads.html"><span class="ic">⬇️</span><h3>Downloads</h3><p>The API, the mod compiler (command line and in-game), the compiled mod loader and example mods.</p><span class="go">Get the tools →</span></a>
<a class="card" href="/docs/compiler.html"><span class="ic">📦</span><h3>Mod compiler</h3><p>Bundle a mod and its images, sounds or video into one file you can share.</p><span class="go">How it works →</span></a>
</div></section>

<section><h2>Quick start</h2>
<ol class="steps big"><li>Download <a href="/downloads/nabloo-mod-api.standalone.js" download>nabloo-mod-api.standalone.js</a>.</li>
<li>In the game: <b>Main Menu → Mods → Custom Mod Sources</b>, add that file.</li>
<li>Save this as <code>hello.js</code> and add it too:
<pre><code>NABLOO.mod({ id: "hello", name: "Hello" }, (m) =&gt; {
  m.menu.add({ id: "hi", title: "Hello", text: "Say hi",
    onClick: () =&gt; m.notice("Hello!", "It works!", null, true) });
});</code></pre></li>
<li>Open <b>Main Menu → Mods</b>. Your row is there. Next: the <a href="/docs/#tutorials">tutorials</a>.</li></ol></section>`;

// ---------------------------------------------------------------- downloads
const rows = DOWNLOADS.map((d) => {
  const f = `site/downloads/${d.file}`;
  const h = sha(f);
  return `<article class="dl"><div><h3>${esc(d.name)}${d.tag ? ` <span class="tag">${esc(d.tag)}</span>` : ""}</h3><p>${esc(d.text)}</p>
<p class="meta"><code>${esc(d.file)}</code> · ${kb(statSync(f).size)} · sha256 <code class="hash" title="${h}">${h.slice(0, 12)}…</code> <button class="copy" data-copy="${h}">copy</button></p></div>
<a class="btn" href="/downloads/${d.file}" download>Download</a></article>`;
}).join("");
const exs = readdirSync("site/downloads/examples").sort().map((f) => `<li><a href="/downloads/examples/${f}" download>${f}</a></li>`).join("");
const downloads = `<h1>Downloads</h1><p class="lead">Dev tools and mods. Install a <code>.js</code> through <b>Main Menu → Mods → Custom Mod Sources</b>. After editing a mod, remove and re-add it: the game keeps a snapshot of each file.</p>
<h2>Tools</h2>${rows}
<h2>Individual examples</h2><ul class="files">${exs}</ul>
<h2>The game</h2><div class="cards"><a class="card" href="${LINKS.web}"><h3>🌐 Web</h3><p>nabloolife.com</p></a><a class="card" href="${LINKS.apkRuns}"><h3>🤖 Android APK</h3><p>GitHub Actions artifact</p></a><a class="card" href="${LINKS.ipaRuns}"><h3>🍎 iOS IPA</h3><p>GitHub Actions artifact (unsigned)</p></a></div>
<p class="note">The APK is about 190 MB, so it is linked from the build page instead of being stored here.</p>`;

// ---------------------------------------------------------------- docs
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
function render(md) {
  const toc = [];
  const r = new marked.Renderer();
  r.heading = ({ tokens, depth, text }) => {
    const html = marked.Parser.parseInline(tokens);
    const id = slug(text);
    if (depth === 2 || depth === 3) toc.push({ depth, id, text: html.replace(/<[^>]+>/g, "") });
    return `<h${depth} id="${id}">${html}</h${depth}>\n`;
  };
  marked.use({ renderer: r, gfm: true });
  return { html: marked.parse(md).replace(/href="examples\/"/g, 'href="/downloads.html"'), toc };
}
function docPage(src, title, key) {
  const { html, toc } = render(readFileSync(src, "utf8"));
  const side = `<aside class="toc"><b>On this page</b>${toc.map((t) => `<a class="d${t.depth}" href="#${t.id}">${esc(t.text)}</a>`).join("")}</aside>`;
  return page({ title, key, wide: true, body: `<div class="doc">${side}<article class="md">${html}</article></div>` });
}

mkdirSync("site/docs", { recursive: true });
const out = {
  "site/index.html": page({ title: "Home", key: "home", body: home }),
  "site/downloads.html": page({ title: "Downloads", key: "dl", body: downloads }),
  "site/docs/index.html": docPage("src/api.md", "API docs", "docs"),
  "site/docs/compiler.html": docPage("src/compiler.md", "Mod compiler", "comp"),
  "site/404.html": page({ title: "Not found", key: "", body: `<h1>Page not found</h1><p><a href="/">Back to the hub</a></p>` }),
};
// links are made relative so the site works at a domain root or under /repo-name/ (GitHub Pages)
const relink = (file, html) => {
  const up = "../".repeat(file.replace("site/", "").split("/").length - 1);
  return html.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_, a, path) => `${a}="${up}${path || (up ? "" : "./")}${path === "" && up ? "" : ""}"`);
};
for (const [f, c] of Object.entries(out)) writeFileSync(f, relink(f, c));
console.log("built", Object.keys(out).length, "pages");
