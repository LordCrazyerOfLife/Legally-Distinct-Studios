// highlight the install card for the visitor's phone, copy buttons, current section in the docs sidebar
(() => {
  const ua = navigator.userAgent, os = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "";
  if (os) document.querySelector(`[data-os="${os}"]`)?.classList.add("hl");
  document.querySelectorAll(".copy").forEach((b) => (b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => ((b.textContent = "copied"), setTimeout(() => (b.textContent = "copy"), 1200)))));
  const links = [...document.querySelectorAll(".toc a")];
  if (!links.length || !("IntersectionObserver" in window)) return;
  const map = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (links.forEach((l) => l.classList.remove("on")), map.get(e.target.id)?.classList.add("on"))), { rootMargin: "-80px 0px -70% 0px" });
  map.forEach((_, id) => document.getElementById(id) && io.observe(document.getElementById(id)));
})();
