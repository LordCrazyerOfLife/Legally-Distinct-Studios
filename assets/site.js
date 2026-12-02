(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const flash = (el, text) => { const old = el.textContent; el.textContent = text; setTimeout(() => (el.textContent = old), 1200); };
  const copy = (t, el) => navigator.clipboard?.writeText(t).then(() => flash(el, "copied"));

  // highlight the install card that matches the visitor's phone
  const ua = navigator.userAgent, os = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "";
  if (os) $(`.plat[data-os="${os}"]`)?.classList.add("me");

  // copy buttons: checksums and code blocks
  $$(".copy").forEach((b) => (b.onclick = () => copy(b.dataset.copy, b)));
  $$("pre").forEach((pre) => {
    const b = document.createElement("button");
    b.className = "copycode"; b.textContent = "copy"; b.type = "button";
    b.onclick = () => copy(pre.innerText.replace(/\ncopy$/, ""), b);
    pre.appendChild(b);
  });

  // sidebar: filter, and highlight the section being read
  const links = $$(".toc .links a"), filter = $(".toc input");
  if (filter) filter.oninput = () => { const q = filter.value.toLowerCase(); links.forEach((a) => (a.style.display = a.textContent.toLowerCase().includes(q) ? "" : "none")); };
  if (links.length && "IntersectionObserver" in window) {
    const map = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { links.forEach((l) => l.classList.remove("on")); const a = map.get(e.target.id); a?.classList.add("on"); a?.scrollIntoView({ block: "nearest" }); } }), { rootMargin: "-100px 0px -70% 0px" });
    map.forEach((_, id) => document.getElementById(id) && io.observe(document.getElementById(id)));
  }
})();
