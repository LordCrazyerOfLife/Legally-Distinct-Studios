(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const copy = (text, el) => navigator.clipboard?.writeText(text).then(() => { const old = el.textContent; el.textContent = "copied"; setTimeout(() => (el.textContent = old), 1200); });
  // mark the download row that matches the visitor's phone
  const ua = navigator.userAgent, os = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "";
  if (os) $(`.row[data-os="${os}"]`)?.classList.add("me");
  $$(".copy").forEach((b) => (b.onclick = () => copy(b.dataset.copy, b)));
  $$("pre").forEach((pre) => {
    const b = document.createElement("button");
    b.className = "copycode"; b.type = "button"; b.textContent = "copy";
    b.onclick = () => copy(pre.innerText.replace(/\ncopy$/, ""), b);
    pre.appendChild(b);
  });
})();
