/*! NaBlooLife Modding API  (window.NABLOO)
 *
 * One small, documented surface for mods, so they stop reaching into the game's globals by hand.
 * Loads after mod-switch.js and before the mod loaders. Full guide: docs/MODDING-API.md
 *
 *   NABLOO.mod({ id, name, version }, (m) => {
 *     m.on("age", ({ age }) => { ... });
 *     m.menu.add({ id: "hi", title: "Hello", text: "Say hi", onClick: () => m.notice("Hi", "Hello!") });
 *   });
 *
 * Everything a mod adds through its handle `m` is tracked, so switching the mod off
 * (or m.dispose()) removes its listeners, rows, events and function wraps again.
 */
(() => {
  "use strict";
  if (window.NABLOO) return;

  const API = 1;
  const VERSION = "1.0.0";
  const warn = (...a) => console.warn("[NABLOO]", ...a);
  const lib = {
    rint: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
    chance: (p) => Math.random() < p,
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    clamp: (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v)),
    usd: (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US"),
    weighted(items, weight) {
      const w = items.map((x) => Math.max(0, typeof weight === "function" ? weight(x) : x[weight] ?? 1));
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < items.length; i++) if ((r -= w[i]) < 0) return items[i];
      return items[items.length - 1];
    },
    shuffle: (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]),
    // seeded random: const r = lib.seed("abc"); r() -> 0..1 (same seed, same sequence)
    seed(str) {
      let h = 1779033703 ^ String(str).length;
      for (const c of String(str)) (h = Math.imul(h ^ c.charCodeAt(0), 3432918353)), (h = (h << 13) | (h >>> 19));
      return () => ((h = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)), (h ^= h >>> 16), (h >>> 0) / 4294967296);
    },
    ordinal(n) {
      const v = n % 100;
      return n + (["th", "st", "nd", "rd"][(v - 20) % 10] || ["th", "st", "nd", "rd"][v] || "th");
    },
    plural: (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`,
    compact(n) {
      const a = Math.abs(n), sign = n < 0 ? "-" : "";
      for (const [v, u] of [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]]) if (a >= v) return `${sign}$${+(a / v).toFixed(a / v < 10 ? 2 : 1)}${u}`;
      return `${sign}$${Math.round(a)}`;
    },
    // lib.tpl("Hi {first}, you are {age}", { first: "Sam", age: 9 }) ; {a.b} paths work
    tpl: (str, vars) => String(str).replace(/\{([\w.]+)\}/g, (_, k) => k.split(".").reduce((o, p) => (o == null ? o : o[p]), vars) ?? ""),
    uid: () => Math.random().toString(36).slice(2, 10),
    esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]),
  };
  const gameReady = () =>
    typeof state !== "undefined" &&
    typeof sList !== "undefined" &&
    typeof openMainMenu === "function" &&
    typeof renderStats === "function" &&
    typeof jCard === "function" &&
    !!document.getElementById("ageBtn");

  // ------------------------------------------------------------------ events
  // Names: ready, age, life, death, money, stat, render, menu, activities, screen
  const listeners = new Map(); // event -> Set<{fn, owner}>
  function on(event, fn, owner) {
    if (typeof fn !== "function") throw new TypeError("NABLOO.on(event, fn): fn must be a function");
    const rec = { fn, owner: owner || null };
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(rec);
    return () => listeners.get(event)?.delete(rec);
  }
  function emit(event, data) {
    for (const rec of [...(listeners.get(event) || [])]) {
      try {
        rec.fn(data || {}, event);
      } catch (e) {
        warn(`listener for "${event}" failed${rec.owner ? ` in mod "${rec.owner}"` : ""}:`, e);
      }
    }
  }

  // ------------------------------------------------------------------ ready
  const readyQueue = [];
  let isReady = false;
  function ready(fn) {
    if (isReady) return void queueMicrotask(() => safe(fn));
    readyQueue.push(fn);
  }
  const safe = (fn, ...a) => {
    try {
      return fn(...a);
    } catch (e) {
      warn(e);
    }
  };

  // ------------------------------------------------------------------ function wrapping
  // wrap("notice", (orig, ...args) => ...) replaces a game function (declared with `function`)
  // and returns a function that removes the wrapper again. Wrappers stack and unwind in any order.
  const wrapChains = new Map(); // name -> { base, layers: [] }
  function rebuild(name) {
    const c = wrapChains.get(name);
    let f = c.base;
    for (const layer of c.layers) {
      const inner = f;
      f = function (...a) {
        return layer.fn.call(this, inner, ...a);
      };
    }
    try {
      window[name] = f;
    } catch (e) {
      warn(`cannot wrap ${name}:`, e);
    }
  }
  function wrap(name, fn) {
    if (typeof window[name] !== "function") return warn(`wrap: "${name}" is not a game function`), () => {};
    let c = wrapChains.get(name);
    if (!c) wrapChains.set(name, (c = { base: window[name], layers: [] }));
    const layer = { fn };
    c.layers.push(layer);
    rebuild(name);
    return () => {
      const i = c.layers.indexOf(layer);
      if (i >= 0) c.layers.splice(i, 1), rebuild(name);
    };
  }


  // ------------------------------------------------------------------ boolean states
  // game.is.<name> are read-only getters that always return true/false (false when the game isn't ready).
  const S = () => (typeof state !== "undefined" ? state : null);
  const len = (v) => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : 0);
  const st = (k) => (S() && S().stats ? S().stats[k] || 0 : 0);
  const FLAGS = {
    // life
    alive: (s) => !s.dead,
    dead: (s) => !!s.dead,
    baby: (s) => s.age < 2,
    toddler: (s) => s.age >= 2 && s.age < 5,
    child: (s) => s.age < 13,
    teen: (s) => s.age >= 13 && s.age < 18,
    adult: (s) => s.age >= 18,
    youngAdult: (s) => s.age >= 18 && s.age < 30,
    middleAged: (s) => s.age >= 40 && s.age < 65,
    senior: (s) => s.age >= 65,
    elderly: (s) => s.age >= 80,
    centenarian: (s) => s.age >= 100,
    male: (s) => /^m/i.test(s.gender || ""),
    female: (s) => /^f/i.test(s.gender || ""),
    oldEra: (s) => s.era === "1800s",
    // school and work
    student: (s) => !!s.school && !s.school.graduated,
    inCollege: (s) => !!(s.school && s.school.college),
    hasDegree: (s) => !!s.degree || len(s.degrees) > 0,
    employed: (s) => !!s.job,
    unemployed: (s) => !s.job && s.age >= 18 && !s.retired,
    retired: (s) => !!s.retired,
    inMilitary: (s) => !!(s.job && /military|army|navy|marine|air force|coast guard|seal|ranger|delta/i.test(JSON.stringify(s.job).slice(0, 400))),
    // money
    broke: (s) => s.money < 100,
    inDebt: (s) => s.money < 0,
    wellOff: (s) => s.money >= 100000,
    rich: (s) => s.money >= 1e6,
    millionaire: (s) => s.money >= 1e6,
    multiMillionaire: (s) => s.money >= 1e7,
    billionaire: (s) => s.money >= 1e9,
    homeless: (s) => !!s.homeless,
    ownsBusiness: (s) => len(s.biz) > 0,
    hasCar: (s) => len(s.cars) > 0,
    hasLicense: (s) => !!s.license,
    // people
    married: (s) => !!s.spouse,
    single: (s) => !s.spouse,
    hasExes: (s) => len(s.exes) > 0,
    hasKids: (s) => (s.family || []).some((f) => f.kind === "child"),
    hasPets: (s) => len(s.pets) > 0,
    royal: (s) => !!s.royal && !s.royal.abdicated,
    famous: (s) => typeof fameNow === "function" && fameNow() > 0,
    // crime and trouble
    inPrison: (s) => !!s.prison,
    hasRecord: (s) => (s.record || 0) > 0,
    felon: (s) => !!s.felony,
    inCartel: (s) => !!(s.cartel && s.cartel.active),
    inMafia: (s) => !!(s.mafia && s.mafia.active),
    inPolitics: (s) => !!s.politics && len(s.politics) > 0,
    addicted: (s) => len(s.addictions) > 0,
    // stats
    happy: (s) => st("Happiness") >= 80,
    depressed: (s) => st("Happiness") < 20,
    healthy: (s) => st("Health") >= 80,
    sick: (s) => st("Health") < 30,
    dying: (s) => st("Health") < 10,
    smart: (s) => st("Smarts") >= 80,
    genius: (s) => st("Smarts") >= 95,
    dumb: (s) => st("Smarts") < 20,
    attractive: (s) => st("Looks") >= 80,
    ugly: (s) => st("Looks") < 20,
  };
  const is = {};
  for (const [name, fn] of Object.entries(FLAGS))
    Object.defineProperty(is, name, {
      enumerable: true,
      get() {
        const s = S();
        if (!s || !s.stats) return false;
        try {
          return !!fn(s);
        } catch {
          return false;
        }
      },
    });
  // game.flags() -> { alive: true, married: false, ... }   game.has("rich", "married") -> all true
  const flags = () => Object.fromEntries(Object.keys(FLAGS).map((k) => [k, is[k]]));
  const has = (...names) => names.every((n) => (n in FLAGS ? is[n] : (warn(`unknown state "${n}"`), false)));
  // lets a mod add its own state: game.defineState("cursed", (s) => !!s.modData?.x?.cursed)
  function defineState(name, fn) {
    if (name in FLAGS) throw new Error(`state "${name}" already exists`);
    FLAGS[name] = fn;
    Object.defineProperty(is, name, { enumerable: true, configurable: true, get: () => { const s = S(); try { return !!(s && s.stats && fn(s)); } catch { return false; } } });
    return () => { delete FLAGS[name]; delete is[name]; };
  }

  // ------------------------------------------------------------------ game helpers
  const game = {
    // the person you are playing
    get player() {
      const s = game.state;
      if (!s) return null;
      return { first: s.first, last: typeof SURNAME !== "undefined" ? SURNAME : s.last, age: s.age, gender: s.gender, country: s.country, city: s.city, money: s.money, era: s.era };
    },
    get family() {
      return game.state && Array.isArray(game.state.family) ? game.state.family : [];
    },
    get children() {
      return game.family.filter((f) => f.kind === "child");
    },
    get spouse() {
      return (game.state && game.state.spouse) || null;
    },
    unlockAchievement(name, text) {
      if (typeof showAchievement === "function") safe(showAchievement, name, text);
    },
    is,
    flags,
    has,
    defineState,
    get state() {
      return typeof state !== "undefined" ? state : null;
    },
    get age() {
      return game.state ? game.state.age : 0;
    },
    get alive() {
      return !!game.state && !game.state.dead;
    },
    get money() {
      return game.state ? game.state.money : 0;
    },
    addMoney(n, why) {
      if (!game.state) return 0;
      game.state.money = Math.round(game.state.money + n);
      if (why) game.say(`${n < 0 ? "Spent" : "Got"} ${lib.usd(Math.abs(n))} — ${lib.esc(why)}`);
      game.refresh();
      return game.state.money;
    },
    setMoney(n) {
      if (game.state) (game.state.money = Math.round(n)), game.refresh();
    },
    stat(name) {
      return game.state && game.state.stats ? game.state.stats[name] : undefined;
    },
    addStat(name, d) {
      const s = game.state && game.state.stats;
      if (!s || !(name in s)) return undefined;
      s[name] = lib.clamp(Math.round(s[name] + d));
      game.refresh();
      return s[name];
    },
    setStat(name, v) {
      const s = game.state && game.state.stats;
      if (!s || !(name in s)) return undefined;
      s[name] = lib.clamp(Math.round(v));
      game.refresh();
      return s[name];
    },
    refresh() {
      if (typeof renderStats === "function") safe(renderStats);
    },
    // adds a line to the life log (HTML allowed)
    say(html) {
      if (typeof say === "function") safe(say, html);
    },
    notice(title, text, onOk, force) {
      if (typeof notice === "function") notice(title, text, onOk, force);
    },
    // jCard({tag,title,lead,iconSrc,choices:[[label,fn],...],ok,close,green,brick,rows,person})
    card(opts) {
      if (typeof jCard === "function") jCard(opts);
    },
    confirm(...a) {
      if (typeof iosConfirm === "function") return iosConfirm(...a);
    },
    play(sound) {
      if (typeof play === "function") safe(play, sound);
    },
    save() {
      return typeof saveLife === "function" ? saveLife() : Promise.resolve(false);
    },
    // runs fn once no popup is open
    whenClear(fn) {
      if (typeof whenClear === "function") return whenClear(fn);
      setTimeout(fn, 400);
    },
    ageUp() {
      document.getElementById("ageBtn")?.click();
    },
  };

  // ------------------------------------------------------------------ UI
  const ui = {
    // Opens a full game screen made of themed rows.
    //   screen({ title, sub, sections:[{ title, rows:[{ id, icon, title, text, onClick, disabled, chev }] }], back })
    screen(o) {
      if (typeof sList === "undefined") return;
      sTitle.textContent = o.title || "";
      if (typeof sSub !== "undefined") {
        sSub.style.display = o.sub ? "" : "none";
        sSub.textContent = o.sub || "";
      }
      if (typeof sBack !== "undefined") {
        sBack.innerHTML = typeof BACK_ICON !== "undefined" ? BACK_ICON : "‹";
        sBack.onclick = o.back || (() => screen.classList.remove("open"));
      }
      const handlers = new Map();
      let n = 0;
      const rowHtml = (r) => {
        const id = `nb-r${n++}`;
        if (r.onClick && !r.disabled) handlers.set(id, r.onClick);
        const img = r.icon ? `<img src="${lib.esc(r.icon)}" alt="">` : "";
        return (
          `<div class="row${r.disabled ? " dis" : ""}" data-nbr="${id}"${r.id ? ` id="${lib.esc(r.id)}"` : ""}>${img}` +
          `<div class="t"><b>${lib.esc(r.title || "")}</b>${r.text ? `<span>${lib.esc(r.text)}</span>` : ""}</div>` +
          `${r.chev === false || !r.onClick ? "" : typeof CHEV !== "undefined" ? CHEV : ""}</div>`
        );
      };
      sList.innerHTML = (o.sections || [])
        .map((s) => (s.title ? `<div class="sec">${lib.esc(s.title)}</div>` : "") + (s.html || "") + (s.rows || []).map(rowHtml).join(""))
        .join("");
      sList.querySelectorAll("[data-nbr]").forEach((el) => (el.onclick = () => safe(handlers.get(el.dataset.nbr), el)));
      sList.scrollTop = 0;
      screen.classList.add("open");
      emit("screen", { title: o.title });
    },
    // small message that fades away
    toast(text, ms = 2200) {
      const el = document.createElement("div");
      el.textContent = text;
      el.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);max-width:80%;z-index:2147483000;padding:10px 16px;border-radius:14px;background:rgba(20,20,24,.92);color:#fff;font:700 14px system-ui,sans-serif;text-align:center;pointer-events:none;transition:opacity .3s";
      document.body.appendChild(el);
      setTimeout(() => ((el.style.opacity = 0), setTimeout(() => el.remove(), 350)), ms);
    },
    // themed dialog. ask({title,text,buttons:["Yes","No"],input:{value,placeholder,type}}) -> Promise<{index,label,value}|null>
    ask(o) {
      return new Promise((res) => {
        const host = document.querySelector(".phone") || document.body;
        const wrap = document.createElement("div");
        wrap.className = "ios-wrap";
        const btns = o.buttons || ["OK"];
        wrap.innerHTML =
          `<div class="ios-box"><h4>${lib.esc(o.title || "")}</h4>${o.text ? `<p>${lib.esc(o.text)}</p>` : ""}` +
          (o.input ? `<input class="nb-in" type="${o.input.type || "text"}" value="${lib.esc(o.input.value ?? "")}" placeholder="${lib.esc(o.input.placeholder || "")}" style="width:100%;box-sizing:border-box;margin:8px 0;padding:10px;border-radius:10px;border:1px solid #8884;font:600 16px system-ui;background:transparent;color:inherit">` : "") +
          btns.map((b, i) => `<button data-i="${i}">${i === btns.length - 1 && btns.length > 1 ? `<b>${lib.esc(b)}</b>` : lib.esc(b)}</button>`).join("") +
          "</div>";
        const done = (v) => (wrap.remove(), res(v));
        wrap.querySelectorAll("button").forEach((b) => (b.onclick = () => done({ index: +b.dataset.i, label: btns[+b.dataset.i], value: wrap.querySelector(".nb-in")?.value })));
        host.append(wrap);
        wrap.querySelector(".nb-in")?.focus();
      });
    },
    // yes/no -> Promise<boolean>
    async yesNo(title, text, yes = "Yes", no = "Cancel") {
      const r = await ui.ask({ title, text, buttons: [yes, no] });
      return !!r && r.index === 0;
    },
    // text/number entry -> Promise<string|null>
    async prompt(title, text, value = "", type = "text") {
      const r = await ui.ask({ title, text, buttons: ["Cancel", "OK"], input: { value, type } });
      return r && r.index === 1 ? r.value : null;
    },
    // pick one of several -> Promise<index|-1>
    async choose(title, text, labels) {
      const r = await ui.ask({ title, text, buttons: [...labels, "Cancel"] });
      return r && r.index < labels.length ? r.index : -1;
    },
    // HTML for a stat-style progress bar (value 0-100)
    bar: (v, color = "var(--green,#35c759)") => `<div style="height:8px;border-radius:6px;background:#8883;overflow:hidden"><div style="height:100%;width:${lib.clamp(v)}%;background:${color}"></div></div>`,
    close() {
      if (typeof screen !== "undefined") screen.classList.remove("open");
    },
    css(text, id) {
      const el = document.createElement("style");
      if (id) el.id = id;
      el.textContent = text;
      document.head.appendChild(el);
      return el;
    },
  };

  // ------------------------------------------------------------------ registries
  const commands = new Map(); // name -> { mod, fn, help }
  const exportsMap = new Map(); // mod id -> object
  const modWaiters = new Map(); // id -> [fn]
  const achievementsDone = () => { try { return new Set(JSON.parse(localStorage.getItem(NS + "_ach") || "[]")); } catch { return new Set(); } };
  const menuRows = new Map(); // key -> { mod, def }
  const activityRows = new Map();
  const lifeEvents = new Map(); // key -> { mod, def }

  const rowKey = (mod, id) => `${mod}:${id}`;
  const domId = (kind, key) => `nb-${kind}-${key.replace(/[^a-z0-9_-]/gi, "_")}`;

  function placeMenuRows() {
    if (typeof sList === "undefined") return;
    for (const [key, { mod, def }] of menuRows) {
      if (mod === "nabloo" && !mods.size) continue;
      const id = domId("menu", key);
      if (document.getElementById(id)) continue;
      const text = typeof def.text === "function" ? def.text() : def.text || "";
      if (window.MOD_SWITCH && MOD_SWITCH.menuRow) {
        MOD_SWITCH.menuRow(id, def.order ?? 50, lib.esc(def.title), lib.esc(text), () => safe(def.onClick));
        const img = document.querySelector(`#${id} img`);
        if (img && def.icon) img.src = def.icon;
      } else {
        const row = document.createElement("div");
        row.className = "row";
        row.id = id;
        row.innerHTML = `<img src="${lib.esc(def.icon || "ui/gear.png")}"><div class="t"><b>${lib.esc(def.title)}</b><span>${lib.esc(text)}</span></div>${typeof CHEV !== "undefined" ? CHEV : ""}`;
        row.onclick = () => safe(def.onClick);
        sList.insertBefore(row, sList.querySelector(".mm-foot"));
      }
    }
  }
  function placeActivityRows() {
    if (typeof sList === "undefined") return;
    const anchor = sList.querySelector("[data-act]");
    for (const [key, { def }] of activityRows) {
      const id = domId("act", key);
      if (document.getElementById(id)) continue;
      const locked = def.minAge && game.age < def.minAge;
      const row = document.createElement("div");
      row.className = "row" + (locked ? " dis" : "");
      row.id = id;
      row.innerHTML =
        `<img src="${lib.esc(def.icon || "emoji/2b50.png")}"><div class="t"><b>${lib.esc(def.title)}</b>` +
        `<span>${lib.esc(def.text || (locked ? `Unlocks at age ${def.minAge}` : ""))}</span></div>${locked ? "" : typeof CHEV !== "undefined" ? CHEV : ""}`;
      if (!locked) row.onclick = () => safe(def.onClick);
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor);
      else sList.appendChild(row);
    }
  }
  function removeDom(kind, key) {
    document.getElementById(domId(kind, key))?.remove();
  }

  // ----- life events (shown after a birthday) ------------------------------------
  const MAX_EVENTS_PER_YEAR = 1;
  function eventData(mod) {
    const s = game.state;
    if (!s) return null;
    return ((s.modData ||= {})[mod] ||= {});
  }
  function runChoice(ev, ch, ctx) {
    const e = ch.effect || {};
    if (typeof e.money === "number") game.addMoney(e.money);
    for (const [k, d] of Object.entries(e.stats || {})) game.addStat(k, d);
    if (ch.log || e.log) game.say(ch.log || e.log);
    if (typeof ch.run === "function") safe(ch.run, ctx);
    if (ch.result) game.notice(ev.title || "Result", ch.result, null, true);
    emit("event", { id: ev.id, choice: ch.label });
  }
  function fireEvent(rec) {
    const { mod, def: ev } = rec;
    const d = eventData(mod);
    if (ev.once !== false) ((d.seen ||= []).includes(ev.id) || d.seen.push(ev.id));
    const ctx = { state: game.state, age: game.age, event: ev, api: NABLOO };
    const choices = (ev.choices || [{ label: "OK" }]).filter((c) => !c.when || safe(c.when, ctx));
    game.play("choice");
    game.card({
      tag: ev.tag || "Event",
      title: ev.title,
      lead: typeof ev.text === "function" ? ev.text(ctx) : ev.text,
      iconSrc: ev.icon || "emoji/2753.png",
      brick: !!ev.brick,
      green: !!ev.green,
      choices: choices.map((c) => [c.label, () => runChoice(ev, c, ctx)]),
    });
  }
  function rollEvents() {
    if (!game.alive || !lifeEvents.size) return;
    const s = game.state;
    const pool = [...lifeEvents.values()].filter(({ mod, def: ev }) => {
      const d = eventData(mod) || {};
      if (ev.once !== false && (d.seen || []).includes(ev.id)) return false;
      if (ev.minAge != null && s.age < ev.minAge) return false;
      if (ev.maxAge != null && s.age > ev.maxAge) return false;
      if (ev.when && !safe(ev.when, { state: s, age: s.age })) return false;
      const p = typeof ev.chance === "function" ? safe(ev.chance, { state: s, age: s.age }) : ev.chance ?? 0.15;
      return lib.chance(p);
    });
    pool.sort(() => Math.random() - 0.5);
    pool.slice(0, MAX_EVENTS_PER_YEAR).forEach((rec) => game.whenClear(() => game.alive && fireEvent(rec)));
  }

  // ------------------------------------------------------------------ install hooks (once the game is up)
  let last = { money: null, stats: {}, life: null, flags: null };
  function install() {
    document.getElementById("ageBtn").addEventListener("click", () => game.state && !game.state.dead && emit("beforeAge", { age: game.age }), true);
    document.getElementById("ageBtn").addEventListener("click", () => {
      if (!game.state || game.state.dead) return;
      emit("age", { age: game.age });
      rollEvents();
    });
    if (typeof die === "function") wrap("die", (orig, ...a) => (emit("death", { age: game.age, cause: a[0] }), orig(...a)));
    wrap("openMainMenu", (orig, ...a) => {
      const r = orig(...a);
      placeMenuRows();
      emit("menu", {});
      return r;
    });
    if (typeof openActivities === "function")
      wrap("openActivities", (orig, ...a) => {
        const r = orig(...a);
        placeActivityRows();
        emit("activities", {});
        return r;
      });
    wrap("renderStats", (orig, ...a) => {
      const r = orig(...a);
      const s = game.state;
      if (s) {
        if (s.lifeId !== last.life) (last.life = s.lifeId), emit("life", { id: s.lifeId });
        if (last.money !== null && s.money !== last.money) emit("money", { from: last.money, to: s.money });
        last.money = s.money;
        for (const [k, v] of Object.entries(s.stats || {})) {
          if (k in last.stats && last.stats[k] !== v) emit("stat", { name: k, from: last.stats[k], to: v });
          last.stats[k] = v;
        }
      }
      if (s && s.stats) {
        const f = flags();
        if (last.flags) for (const k in f) if (f[k] !== last.flags[k]) emit("state", { name: k, value: f[k] }), emit("state:" + k, { value: f[k] });
        last.flags = f;
      }
      emit("render", {});
      return r;
    });
    isReady = true;
    readyQueue.splice(0).forEach((fn) => safe(fn));
    emit("ready", {});
  }
  (function boot() {
    if (!gameReady()) return setTimeout(boot, 120);
    install();
  })();

  // ------------------------------------------------------------------ mod handles
  const mods = new Map(); // id -> handle
  const NS = "nabloo-mod:";

  function mod(meta, setup) {
    if (typeof meta === "string") meta = { id: meta };
    if (!meta || !/^[\w.-]+$/.test(meta.id || "")) throw new Error('NABLOO.mod needs { id } using letters, digits, "-", "_" or "."');
    if (mods.has(meta.id)) mods.get(meta.id).dispose();

    const undo = []; // cleanup callbacks
    const mine = (map, kind) => ({
      add(def) {
        if (!def || !def.id) throw new Error(`${kind}.add needs an id`);
        const key = rowKey(meta.id, def.id);
        map.set(key, { mod: meta.id, def });
        undo.push(() => (map.delete(key), removeDom(kind === "events" ? "ev" : kind === "menu" ? "menu" : "act", key)));
        // place at once if the matching screen is already open
        if (isReady) kind === "menu" ? placeMenuRows() : kind === "activities" && placeActivityRows();
        return () => (map.delete(key), removeDom(kind === "menu" ? "menu" : "act", key));
      },
      remove(id) {
        const key = rowKey(meta.id, id);
        map.delete(key);
        removeDom(kind === "menu" ? "menu" : "act", key);
      },
    });

    const store = {
      get: (k, d) => {
        try {
          const v = localStorage.getItem(NS + meta.id + ":" + k);
          return v == null ? d : JSON.parse(v);
        } catch {
          return d;
        }
      },
      set: (k, v) => {
        try {
          localStorage.setItem(NS + meta.id + ":" + k, JSON.stringify(v));
        } catch (e) {
          warn("storage full?", e);
        }
      },
      remove: (k) => localStorage.removeItem(NS + meta.id + ":" + k),
      keys: () =>
        Object.keys(localStorage)
          .filter((k) => k.startsWith(NS + meta.id + ":"))
          .map((k) => k.slice((NS + meta.id + ":").length)),
    };
    // data that lives inside the current life's save
    const life = {
      get: (k, d) => {
        const v = (eventData(meta.id) || {})[k];
        return v === undefined ? d : v;
      },
      set: (k, v) => {
        const d = eventData(meta.id);
        if (d) d[k] = v;
      },
    };

    const events = mine(lifeEvents, "events");

    // ---- helpers for per-life data
    const lget = (k, mk) => {
      const d = eventData(meta.id);
      return d ? (d[k] ??= mk()) : mk();
    };
    const label = meta.name || meta.id;
    const openMain = () => typeof openMainMenu === "function" && openMainMenu();

    // ---- settings: m.settings.add({id,type:"toggle|number|choice|text",title,text,default,min,max,options,onChange})
    const settingDefs = new Map();
    const skey = (id) => "setting:" + id;
    const settings = {
      add(def) {
        if (!def || !def.id) throw new Error("settings.add needs an id");
        settingDefs.set(def.id, { type: "toggle", ...def });
        undo.push(() => settingDefs.delete(def.id));
        m.menu.add({ id: "__settings", title: `${label} Settings`, text: "Options for this mod", order: 70, onClick: settings.open });
        return def.id;
      },
      get(id) {
        const v = store.get(skey(id), undefined);
        return v === undefined ? settingDefs.get(id)?.default : v;
      },
      set(id, v) {
        const old = settings.get(id);
        store.set(skey(id), v);
        const d = settingDefs.get(id);
        if (d && d.onChange) safe(d.onChange, v, old);
        emit("setting", { mod: meta.id, id, value: v, old });
      },
      open() {
        const opt = (d) => (d.options || []).map((o) => (typeof o === "object" ? o : { value: o, label: String(o) }));
        const draw = () =>
          ui.screen({
            title: label.toUpperCase(),
            back: openMain,
            sections: [
              {
                rows: [...settingDefs.values()].map((d) => {
                  const v = settings.get(d.id);
                  const shown = d.type === "toggle" ? (v ? "On" : "Off") : d.type === "choice" ? opt(d).find((o) => o.value === v)?.label ?? v : v;
                  return {
                    title: d.title || d.id,
                    text: `${shown}${d.text ? " — " + d.text : ""}`,
                    onClick: async () => {
                      if (d.type === "toggle") settings.set(d.id, !v);
                      else if (d.type === "choice") {
                        const o = opt(d), i = o.findIndex((x) => x.value === v);
                        settings.set(d.id, o[(i + 1) % o.length].value);
                      } else {
                        const r = await ui.prompt(d.title || d.id, d.text || "", v ?? "", d.type === "number" ? "number" : "text");
                        if (r === null) return;
                        settings.set(d.id, d.type === "number" ? lib.clamp(parseFloat(r) || 0, d.min ?? -Infinity, d.max ?? Infinity) : r);
                      }
                      draw();
                    },
                  };
                }),
              },
            ],
          });
        draw();
      },
    };

    // ---- time: m.later(years, name, data) + m.onLater(name, fn)  (survives save/load) · m.every(years, fn)
    const laterHandlers = new Map();
    const later = {
      later(years, name, data) {
        lget("_later", () => []).push({ at: game.age + Math.max(0, years), name, data });
      },
      onLater(name, fn) {
        laterHandlers.set(name, fn);
        undo.push(() => laterHandlers.delete(name));
      },
      every(years, fn) {
        return m.on("age", (e) => e.age > 0 && e.age % years === 0 && fn(e));
      },
    };
    const tickLater = ({ age }) => {
      const q = lget("_later", () => []);
      const due = q.filter((x) => x.at <= age);
      if (!due.length) return;
      const d = eventData(meta.id);
      d._later = q.filter((x) => x.at > age);
      due.forEach((x) => laterHandlers.has(x.name) && safe(laterHandlers.get(x.name), x.data, { age }));
    };

    // ---- inventory (per life)
    const inventory = {
      add(id, n = 1) {
        const inv = lget("_inv", () => ({}));
        inv[id] = (inv[id] || 0) + n;
        emit("item", { mod: meta.id, id, count: inv[id], delta: n });
        return inv[id];
      },
      remove(id, n = 1) {
        const inv = lget("_inv", () => ({}));
        if ((inv[id] || 0) < n) return false;
        inv[id] -= n;
        if (!inv[id]) delete inv[id];
        emit("item", { mod: meta.id, id, count: inv[id] || 0, delta: -n });
        return true;
      },
      count: (id) => lget("_inv", () => ({}))[id] || 0,
      has: (id, n = 1) => inventory.count(id) >= n,
      list: () => ({ ...lget("_inv", () => ({})) }),
      clear: () => eventData(meta.id) && delete eventData(meta.id)._inv,
    };

    // ---- custom stats shown with bars: m.stats.define({id,name,start,min,max,color})
    const statDefs = new Map();
    const stats = {
      define(def) {
        statDefs.set(def.id, { name: def.id, start: 50, min: 0, max: 100, ...def });
        undo.push(() => statDefs.delete(def.id));
      },
      get(id) {
        const d = statDefs.get(id);
        return lget("_stats", () => ({}))[id] ?? (d ? d.start : undefined);
      },
      set(id, v) {
        const d = statDefs.get(id);
        if (!d) return undefined;
        const from = stats.get(id), to = lib.clamp(Math.round(v), d.min, d.max);
        lget("_stats", () => ({}))[id] = to;
        if (to !== from) emit("modstat", { mod: meta.id, id, from, to });
        return to;
      },
      add: (id, delta) => stats.set(id, stats.get(id) + delta),
      list: () => [...statDefs.values()].map((d) => ({ id: d.id, name: d.name, value: stats.get(d.id), min: d.min, max: d.max })),
      open() {
        ui.screen({
          title: label.toUpperCase(),
          back: openMain,
          sections: [{ html: stats.list().map((d) => `<div class="row"><div class="t"><b>${lib.esc(d.name)}</b><span>${d.value} / ${d.max}</span>${ui.bar(((d.value - d.min) / (d.max - d.min)) * 100, statDefs.get(d.id).color)}</div></div>`).join("") }],
        });
      },
    };

    // ---- achievements (kept across lives)
    const achDefs = new Map();
    const achievements = {
      add(def) {
        if (!def || !def.id) throw new Error("achievements.add needs an id");
        achDefs.set(def.id, def);
        undo.push(() => achDefs.delete(def.id));
        achievements.check();
      },
      has: (id) => achievementsDone().has(`${meta.id}:${id}`),
      unlock(id) {
        const d = achDefs.get(id);
        const all = achievementsDone();
        if (all.has(`${meta.id}:${id}`)) return false;
        all.add(`${meta.id}:${id}`);
        try {
          localStorage.setItem(NS + "_ach", JSON.stringify([...all]));
        } catch {}
        game.unlockAchievement(d ? d.title : id, d ? d.text : "");
        emit("achievement", { mod: meta.id, id });
        return true;
      },
      list: () => [...achDefs.values()].map((d) => ({ id: d.id, title: d.title, text: d.text, unlocked: achievements.has(d.id) })),
      check() {
        if (!isReady || !game.alive) return;
        const ctx = { state: game.state, age: game.age, is, api: NABLOO_PUBLIC };
        for (const d of achDefs.values()) if (typeof d.when === "function" && !achievements.has(d.id) && safe(d.when, ctx)) achievements.unlock(d.id);
      },
    };

    // ---- console commands: m.command("name", (args, raw) => "text shown", "help")  ->  NABLOO.exec("name a b")
    const command = (name, fn, help) => {
      commands.set(name, { mod: meta.id, fn, help: help || "" });
      undo.push(() => commands.get(name)?.mod === meta.id && commands.delete(name));
    };

    // ---- share code with other mods
    const share = (obj) => {
      exportsMap.set(meta.id, obj);
      (modWaiters.get(meta.id) || []).splice(0).forEach((f) => safe(f, obj));
      undo.push(() => exportsMap.delete(meta.id));
    };

    const installInternals = () => {
      m.on("age", tickLater);
      m.on("age", achievements.check);
      m.on("money", achievements.check);
      m.on("state", achievements.check);
      if (meta.version) {
        const prev = store.get("__version");
        if (prev !== meta.version) {
          if (typeof meta.migrate === "function") safe(meta.migrate, prev, meta.version, m);
          store.set("__version", meta.version);
        }
      }
      for (const need of meta.requires || []) if (!mods.has(need)) warn(`mod "${meta.id}" requires "${need}", which is not loaded`);
    };

    let enabled = false;
    const m = {
      meta,
      get enabled() {
        return enabled;
      },
      api: NABLOO_PUBLIC,
      game,
      is,
      has,
      ui,
      lib,
      store,
      life,
      menu: mine(menuRows, "menu"),
      activities: mine(activityRows, "activities"),
      events,
      settings,
      stats,
      inventory,
      achievements,
      command,
      share,
      later: later.later,
      onLater: later.onLater,
      every: later.every,
      on(event, fn) {
        const off = on(event, fn, meta.id);
        undo.push(off);
        return off;
      },
      defineState(name, fn) {
        const off = game.defineState(name, fn);
        undo.push(off);
        return off;
      },
      wrap(name, fn) {
        const off = wrap(name, fn);
        undo.push(off);
        return off;
      },
      css(text) {
        const el = ui.css(text, `nb-css-${meta.id}-${undo.length}`);
        undo.push(() => el.remove());
        return el;
      },
      timer(fn, ms, repeat) {
        const id = (repeat ? setInterval : setTimeout)(fn, ms);
        undo.push(() => (repeat ? clearInterval : clearTimeout)(id));
        return id;
      },
      cleanup(fn) {
        undo.push(fn);
      },
      say: game.say,
      notice: game.notice,
      card: game.card,
      log: (...a) => console.log(`[${meta.id}]`, ...a),
      enable() {
        if (enabled) return m;
        enabled = true;
        ready(() => {
          if (!enabled) return;
          safe(installInternals);
          if (typeof setup === "function") safe(setup, m);
          emit("modLoaded", { id: meta.id });
        });
        return m;
      },
      disable() {
        if (!enabled) return m;
        enabled = false;
        while (undo.length) safe(undo.pop());
        return m;
      },
      dispose() {
        m.disable();
        mods.delete(meta.id);
      },
    };
    mods.set(meta.id, m);

    // plug into the Custom Mod Sources switch when the mod file is loaded from there
    if (meta.switchable !== false && window.MOD_SOURCES && typeof MOD_SOURCES.register === "function") {
      try {
        MOD_SOURCES.register({ on: () => m.enable(), off: () => m.disable() });
        return m;
      } catch (e) {
        warn("could not register switch:", e);
      }
    }
    return m.enable();
  }

  const NABLOO_PUBLIC = {
    api: API,
    version: VERSION,
    mod,
    mods: () => [...mods.values()].map((m) => ({ ...m.meta, enabled: m.enabled })),
    get: (id) => mods.get(id) || null,
    has: (id) => mods.has(id),
    ready,
    on: (e, fn) => on(e, fn),
    emit,
    wrap,
    game,
    ui,
    lib,
    // run a console command: NABLOO.exec("money 5000")
    exec(line) {
      const parts = String(line).trim().split(/\s+/), name = parts.shift();
      const c = commands.get(name);
      if (!c) return `unknown command "${name}" — try "help"`;
      try {
        const r = c.fn(parts, line);
        return r === undefined ? "ok" : r;
      } catch (e) {
        return "error: " + e.message;
      }
    },
    commands: () => [...commands].map(([name, c]) => ({ name, mod: c.mod, help: c.help })),
    // code another mod shared with m.share(obj)
    use: (id) => exportsMap.get(id) || null,
    whenMod(id, fn) {
      if (exportsMap.has(id)) return void safe(fn, exportsMap.get(id));
      if (!modWaiters.has(id)) modWaiters.set(id, []);
      modWaiters.get(id).push(fn);
    },
    inspect: () => openInspector(),
    // NABLOO.require({ api: 1 }) throws when the game's API is older than the mod needs
    require(need = {}) {
      if (need.api && need.api > API) throw new Error(`This mod needs NABLOO API ${need.api}; the game has ${API}.`);
      return true;
    },
  };
  var NABLOO = NABLOO_PUBLIC;

  // built-in console commands
  const builtin = (name, fn, help) => commands.set(name, { mod: "nabloo", fn, help });
  builtin("help", () => [...commands].map(([n, c]) => `${n}${c.help ? " — " + c.help : ""}`).join("\n"), "list commands");
  builtin("money", ([n]) => (n === undefined ? game.money : game.setMoney(+n) ?? game.money), "money [amount] — show or set cash");
  builtin("stat", ([k, v]) => (v === undefined ? game.stat(k) : game.setStat(k, +v)), "stat <Name> [value]");
  builtin("age", ([n]) => (n && game.state ? ((game.state.age = +n), game.refresh(), game.age) : game.age), "age [n] — show or set age");
  builtin("flags", () => Object.entries(flags()).filter(([, v]) => v).map(([k]) => k).join(", "), "states that are true now");
  builtin("mods", () => NABLOO_PUBLIC.mods().map((x) => `${x.id}${x.enabled ? "" : " (off)"}`).join(", "), "loaded mods");

  // Mod API Inspector: list mods, switch them, see the states that are true
  function openInspector() {
    const draw = () =>
      ui.screen({
        title: "MOD API",
        sub: `API ${API} · v${VERSION}`,
        back: () => typeof openMainMenu === "function" && openMainMenu(),
        sections: [
          {
            title: "Mods",
            rows: [...mods.values()].map((x) => ({ title: x.meta.name || x.meta.id, text: `${x.enabled ? "On" : "Off"}${x.meta.version ? " · v" + x.meta.version : ""} — tap to switch`, onClick: () => ((x.enabled ? x.disable() : x.enable()), setTimeout(draw, 50)) })),
          },
          { title: "True right now", html: `<div style="padding:8px 16px;font:600 13px system-ui;line-height:1.9">${Object.entries(flags()).filter(([, v]) => v).map(([k]) => `<span style="background:#8883;border-radius:8px;padding:3px 8px;margin:2px;display:inline-block">${k}</span>`).join("") || "no life loaded"}</div>` },
          { title: "Commands", html: `<div style="padding:8px 16px;font:600 13px system-ui;opacity:.8">Use <b>NABLOO.exec("help")</b> in the console. ${commands.size} commands.</div>` },
        ],
      });
    draw();
  }
  menuRows.set("nabloo:inspector", { mod: "nabloo", def: { id: "inspector", title: "Mod API", text: "Loaded mods, game states, commands", order: 90, onClick: openInspector } });

  window.NABLOO = NABLOO_PUBLIC;
  window.MOD_API = NABLOO_PUBLIC; // alias
})();

// ---- standalone mod mode ------------------------------------------------------------
// When this file is added from Custom Mod Sources it registers a switch that does nothing,
// so the loader leaves the API alone (the API must stay up for the mods that use it).
try {
  if (window.MOD_SOURCES && typeof MOD_SOURCES.register === "function") MOD_SOURCES.register({ on() {}, off() {} });
} catch (e) {}
