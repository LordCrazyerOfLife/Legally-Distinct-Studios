# NaBlooLife Modding API

`window.NABLOO` (alias `MOD_API`) · API level **1** · version 1.0.0

A small, documented, safe way to make NaBlooLife mods. Instead of poking at the game's internals, you ask the API for
what you need: *add a menu row*, *react when the player ages*, *change money*, *show a dialog*, *save some data*.
Everything a mod adds is tracked, so switching the mod off removes it all again.

**Contents**
[Getting started](#getting-started) · [How it works](#how-it-works) · [Tutorials](#tutorials) · [Reference](#reference) ·
[Recipes](#recipes) · [Troubleshooting](#troubleshooting) · [Good practice](#good-practice) · [Files](#files)

---

## Getting started

### 1. Install the API

The API is a normal JavaScript file. Add **`nabloo-mod-api.standalone.js`** in the game:

1. Main Menu → **Mods** → **Custom Mod Sources**.
2. Pick `nabloo-mod-api.standalone.js` from your files.
3. Leave it on. Its switch does nothing on purpose, because mods that use the API need it running.

If the game you play already includes the API, skip this: the file notices and does nothing.

### 2. Add a mod

Add your own mod file the same way, **after** the API. Load order matters: the API first, your mods second.
Custom Mod Sources keeps a snapshot of each file, so after you edit a mod, **remove it and add it again**.

### 3. Write your first mod

Make a text file called `hello.js`:

```js
NABLOO.mod({ id: "hello", name: "Hello Mod", version: "1.0.0" }, (m) => {
  m.menu.add({
    id: "hi",
    title: "Hello Mod",
    text: "Say hello",
    onClick: () => m.notice("Hello!", "It works!", null, true),
  });
});
```

Add it in Custom Mod Sources. Open **Main Menu → Mods**: there is a "Hello Mod" row. That's the whole loop.

> Mods run with full access to the page. Only load code you trust.

### Testing without a computer

On a phone you can edit mods in any text editor and use the in-game screens to test. For quick experiments, the
console command layer (`NABLOO.exec("money 5000")`) works in any browser dev console, and the **Mod API** row in
Main Menu → Mods shows loaded mods and which game states are true right now.

---

## How it works

### The three parts of a mod

```js
NABLOO.mod(meta, setup);
//         │     └─ function(m) that runs when the game is ready and each time the mod is switched on
//         └─ { id, name, version, requires?, migrate?, switchable? }
```

* **`meta.id`** — required, unique, only `a-z 0-9 - _ .`. Loading the same id twice replaces the first copy.
* **`meta.name`** — shown in screens (defaults to the id).
* **`meta.version`** — optional. When it changes, `meta.migrate(oldVersion, newVersion, m)` runs once.
* **`meta.requires`** — optional list of mod ids. A warning is logged if one isn't loaded.
* **`meta.switchable`** — set `false` to skip the Custom Mod Sources on/off switch.
* **`setup(m)`** — your code. `m` is your **handle** to everything.

### The lifecycle

1. Your file loads and calls `NABLOO.mod(...)`.
2. The API waits until the game is fully up, then runs `setup(m)`. (You never need your own "wait for the game" loop.)
3. If the player switches the mod off in Custom Mod Sources, everything you added through `m` is undone
   (listeners, menu rows, events, timers, styles, wraps, commands…). Switching on runs `setup` again.
4. `m.dispose()` does the same and forgets the mod.

Because `setup` can run more than once, **put all your registrations inside `setup`**, and anything created outside
it (your own DOM nodes, intervals) should be registered with `m.cleanup(fn)` or `m.timer()`.

### Where to keep data

| You want to remember… | Use | Lives… |
|---|---|---|
| a number while the mod runs | a normal variable | until reload |
| an option the player picks | `m.settings` | across lives and reloads |
| anything for the whole player (best score, unlocked cosmetics) | `m.store.get/set` | across lives and reloads |
| anything about **this life** (how many times you did X) | `m.life.get/set`, `m.inventory`, `m.stats`, `m.later` | in this life's save |
| achievements | `m.achievements` | across lives |

`m.store` is JSON in localStorage (keys are namespaced by your mod id). `m.life` lives inside the life's save as
`state.modData[yourId]`, so loading an old life brings its data back and a new life starts clean. Keep both small and JSON-safe.

### Safety nets

* A listener, event or callback that throws is caught and logged. It never breaks the game or other mods.
* `game.is.*` states never throw: they return `false` if there is no life.
* `game.addStat` clamps to 0–100. Unknown stat names are ignored.

---

## Tutorials

Each tutorial is a complete mod, saved in [`examples/`](examples/). Load them one at a time (or all together).

### Tutorial 1 — A menu row that opens a popup

You learn: `NABLOO.mod`, `m.menu.add`, `m.notice`, `m.game.player`.

```js
// Tutorial 1 — a menu row that opens a popup.
NABLOO.mod({ id: "tut-hello", name: "Hello Mod", version: "1.0.0" }, (m) => {
  m.menu.add({
    id: "hello",
    title: "Hello Mod",
    text: "Say hello",
    onClick: () => m.notice("Hello!", `Hi ${m.game.player.first}, you are ${m.game.age} years old.`, null, true),
  });
});
```

* `m.menu.add` puts a row in **Main Menu → Mods**. `text` can also be a function: `text: () => `Score ${n}``.
* `m.notice(title, text, onOk, force)` is the game's own popup. Pass `force = true` so it shows even when another popup is open.
* `m.game.player` gives `{ first, last, age, gender, country, city, money, era }`.

### Tutorial 2 — Reacting to birthdays, with settings

You learn: `m.on("age")`, `m.settings`, `m.is`, `m.game.addMoney`, `m.say`, `m.lib`.

```js
// Tutorial 2 — react to birthdays, with a setting the player can change.
NABLOO.mod({ id: "tut-allowance", name: "Allowance", version: "1.0.0" }, (m) => {
  m.settings.add({ id: "amount", type: "number", title: "Allowance", text: "Dollars per birthday", default: 100, min: 0, max: 10000 });
  m.settings.add({ id: "kidsOnly", type: "toggle", title: "Kids only", text: "Stop at 18", default: true });

  m.on("age", ({ age }) => {
    if (m.settings.get("kidsOnly") && m.is.adult) return;
    const amount = m.settings.get("amount");
    m.game.addMoney(amount);
    m.say(`<i>My parents gave me ${m.lib.usd(amount)} for turning ${m.lib.ordinal(age)}.</i>`);
  });
});
```

* `m.on("age", fn)` runs after the player ages one year. The data has `{ age }`.
* `m.settings.add` creates an option. A **"Allowance Settings"** row appears automatically in Main Menu → Mods, with
  a screen where the player edits the values. Types: `toggle`, `number`, `choice`, `text`. Values are saved for you.
* `m.is.adult` is a boolean state ([full list](#boolean-states)).
* `m.say(html)` writes a line to the life log, so HTML works (`<i>…</i>`). **Escape any text you didn't write yourself** with `m.lib.esc()`.
* `addMoney(n)` accepts negative numbers. Give a second argument to also log a line: `addMoney(-50, "Parking ticket")`.

### Tutorial 3 — A random life event with choices

You learn: `m.events.add`, `chance`, `when`, choice `effect`/`run`/`result`.

```js
// Tutorial 3 — a random life event with choices, plus a state gate.
NABLOO.mod({ id: "tut-event", name: "Street Events", version: "1.0.0" }, (m) => {
  m.events.add({
    id: "stray-dog",
    title: "Stray Dog",
    tag: "Event",
    text: "A hungry stray dog follows you home.",
    minAge: 8,
    chance: 0.12,
    when: ({ state }) => !m.is.inPrison && state.money > 50,
    choices: [
      { label: "Feed it", effect: { money: -20, stats: { Happiness: 6 } }, log: "I fed a stray dog." },
      { label: "Shoo it away", effect: { stats: { Happiness: -3 } }, result: "The dog whimpers and runs off." },
      { label: "Adopt it", when: () => m.is.adult, run: () => m.game.addMoney(-200, "Dog supplies"), result: "You have a new best friend." },
    ],
  });
});
```

* After each birthday the API rolls every registered event. An event is eligible when its age range matches, `when` is true and a
  random roll beats `chance` (0–1; or a function `({state, age}) => 0–1`).
* **At most one mod event appears per birthday**, and each event happens once per life unless you set `once: false`.
* A choice can have:
  * `effect: { money, stats: { Happiness: +5 } }` — applied automatically,
  * `log` — a line for the life log, `result` — a popup shown after choosing,
  * `run(ctx)` — any code, with `ctx = { state, age, event, api }`,
  * `when(ctx)` — hide the choice unless true (above, "Adopt it" only shows to adults).

### Tutorial 4 — A custom stat, an achievement and your own state

You learn: `m.stats`, `m.defineState`, `m.achievements`, `m.has`, the `state:<name>` event.

```js
// Tutorial 4 — a custom stat, an achievement and your own boolean state.
NABLOO.mod({ id: "tut-karma", name: "Karma", version: "1.0.0" }, (m) => {
  m.stats.define({ id: "karma", name: "Karma", start: 50, color: "#a855f7" });
  m.defineState("saint", () => m.stats.get("karma") >= 90);
  m.defineState("sinner", () => m.stats.get("karma") <= 10);

  m.achievements.add({ id: "saint", title: "Saint", text: "Reach 90 Karma", when: () => m.is.saint });

  m.menu.add({ id: "karma", title: "Karma", text: () => `Right now: ${m.stats.get("karma")}`, onClick: m.stats.open });

  // good deeds when you're happy and healthy, bad ones when you're in trouble
  m.on("age", () => {
    if (m.has("happy", "healthy")) m.stats.add("karma", m.lib.rint(0, 4));
    if (m.is.hasRecord) m.stats.add("karma", -m.lib.rint(1, 5));
  });
  m.on("state:saint", ({ value }) => value && m.ui.toast("You feel at peace."));
});
```

* `m.stats.define({ id, name, start, min, max, color })` makes a per-life stat. `get/set/add` clamp to your min/max.
  `m.stats.open()` shows it as a bar screen.
* `m.defineState("saint", fn)` adds `m.is.saint`. It works in `m.has(...)`, in `when:` conditions and fires
  `state` / `state:saint` events when it flips.
* `m.achievements.add({ when })` checks every birthday and whenever money or a state changes, then shows the game's own
  achievement banner once. Achievements persist across lives.

### Tutorial 5 — A shop screen with inventory and delayed effects

You learn: `ui.screen`, `m.inventory`, `m.life`, `m.later` / `m.onLater`, `m.command`.

```js
// Tutorial 5 — a screen with a shop, an inventory and a delayed effect.
NABLOO.mod({ id: "tut-shop", name: "Lucky Shop", version: "1.0.0" }, (m) => {
  const ITEMS = [
    { id: "charm", name: "Lucky Charm", price: 250, text: "Wear it to feel lucky for 3 years" },
    { id: "tonic", name: "Health Tonic", price: 80, text: "Drink it: +10 Health" },
  ];

  function open() {
    m.api.ui.screen({
      title: "LUCKY SHOP",
      sub: `Cash: ${m.lib.usd(m.game.money)}`,
      sections: [
        {
          title: "For sale",
          rows: ITEMS.map((it) => ({
            title: `${it.name} — ${m.lib.usd(it.price)}`,
            text: `${it.text} (you own ${m.inventory.count(it.id)})`,
            disabled: m.game.money < it.price,
            onClick: () => buy(it),
          })),
        },
        { title: "Your things", rows: [{ title: "Use a Lucky Charm", text: `${m.inventory.count("charm")} owned`, onClick: useCharm }] },
      ],
    });
  }

  function buy(it) {
    if (m.game.money < it.price) return m.ui.toast("Not enough money");
    m.game.addMoney(-it.price);
    if (it.id === "tonic") m.game.addStat("Health", 10); // used straight away
    else m.inventory.add(it.id);
    m.ui.toast(`Bought ${it.name}`);
    open(); // redraw with new numbers
  }

  function useCharm() {
    if (!m.inventory.remove("charm")) return m.ui.toast("You have no charm");
    m.life.set("lucky", true);
    m.later(3, "charm-fades"); // survives save/load
    open();
  }
  m.onLater("charm-fades", () => (m.life.set("lucky", false), m.say("<i>My lucky charm stopped working.</i>")));

  // lucky people sometimes find money
  m.on("age", () => m.life.get("lucky", false) && m.lib.chance(0.5) && m.game.addMoney(m.lib.rint(50, 400), "Lucky find"));

  m.menu.add({ id: "shop", title: "Lucky Shop", text: "Buy charms and tonics", onClick: open });
  m.command("shop", () => open(), "open the shop");
});
```

* `ui.screen({ title, sub, sections })` opens a full themed game screen. Each row is `{ title, text, icon, onClick, disabled }`.
  **To refresh a screen, call it again** (see `open()` at the end of `buy`).
* `m.inventory` counts items per life. `remove` returns `false` if you don't own enough.
* `m.later(years, "name", data)` runs `m.onLater("name", fn)` N birthdays from now and **survives save and load**.
  Register the handler (`onLater`) in `setup` so it exists after a reload.
* `m.command("shop", fn)` makes `NABLOO.exec("shop")` work from the browser console, handy for testing.

### Tutorial 6 — Two mods sharing code

You learn: `m.share`, `NABLOO.whenMod`, `meta.requires`.

```js
// Tutorial 6 — two mods working together. Load this file once; it defines both.
NABLOO.mod({ id: "tut-lib", name: "Bonus Library", version: "1.0.0" }, (m) => {
  // share code other mods can call
  m.share({
    payBonus: (amount, why) => (m.game.addMoney(amount, why), m.ui.toast(`+${m.lib.usd(amount)}`)),
    luckyYear: () => m.lib.chance(0.25),
  });
});

NABLOO.mod({ id: "tut-user", name: "Bonus User", version: "1.0.0", requires: ["tut-lib"] }, (m) => {
  // wait until the other mod has shared its code, even if it loads later
  m.api.whenMod("tut-lib", (lib) => {
    m.on("age", () => lib.luckyYear() && lib.payBonus(500, "Lucky year"));
  });
});
```

`m.share(obj)` publishes an object under your mod id. `m.api.whenMod(id, fn)` calls you as soon as it is available,
whichever mod loaded first. `NABLOO.use(id)` returns it directly (or `null`). Use this to build a library other
people's mods depend on, and bump `meta.version` when you change it.

### Tutorial 7 — An Activities entry and wrapping a game function

You learn: `m.activities.add`, `m.wrap`.

```js
// Tutorial 7 — an Activities entry, and changing how the game behaves with wrap().
NABLOO.mod({ id: "tut-wrap", name: "Popup Logger", version: "1.0.0" }, (m) => {
  m.activities.add({
    id: "meditate",
    title: "Meditate",
    text: "Calm your mind",
    minAge: 10,
    onClick: () => (m.game.addStat("Happiness", m.lib.rint(2, 6)), m.notice("Meditate", "You feel calmer.", null, true)),
  });

  // wrap a game function: orig is the original. Call it (or don't), and change args or the result.
  // Here we only watch: log every popup the game shows, then show it as normal.
  m.wrap("notice", (orig, title, text, ...rest) => {
    if (m.settings.get("logPopups")) m.log("popup:", title);
    return orig(title, text, ...rest);
  });
  m.settings.add({ id: "logPopups", type: "toggle", title: "Log popups", text: "Print popup titles to the console", default: true });
});
```

* `m.activities.add` puts a row at the top of **Activities**. Below `minAge` it's greyed out and shows "Unlocks at age N".
* `m.wrap(name, (orig, ...args) => …)` replaces a game function declared with `function` (examples: `notice`, `die`,
  `jCard`, `openMainMenu`). You decide whether to call `orig`. Wrappers stack, and unwind when your mod is switched off.
  Wrap with care: always pass the arguments on and return the original's result unless you mean to change it.

---

## Reference

### `NABLOO` (top level)

| Member | Description |
|---|---|
| `api`, `version` | API level (a number that only grows) and the library version string |
| `mod(meta, setup)` | Create a mod, returns its handle |
| `mods()` | `[{ id, name, version, enabled }]` |
| `get(id)` / `has(id)` | The handle of a loaded mod / whether it exists |
| `ready(fn)` | Run `fn` once the game is ready (runs at once if it already is) |
| `on(event, fn)` / `emit(event, data)` | Global event bus. Mods can emit their own events, e.g. `"my-mod:thing"` |
| `wrap(name, fn)` | Wrap a game function outside a mod. Returns an unwrap function |
| `use(id)` / `whenMod(id, fn)` | Code another mod shared with `m.share` |
| `exec(line)` | Run a console command, returns its text result |
| `commands()` | `[{ name, mod, help }]` |
| `inspect()` | Opens the Mod API screen |
| `require({ api: n })` | Throws if the game's API level is below `n`. Put it at the top of your mod |
| `game`, `ui`, `lib` | Same helpers as on the handle |

### The handle `m`

| Member | Description |
|---|---|
| `m.meta`, `m.enabled` | The meta you passed, and whether it's currently on |
| `m.on(event, fn)` | Listen to a game event. Returns an unsubscribe function |
| `m.menu` | `add({id,title,text,icon,order,onClick})` · `remove(id)` |
| `m.activities` | `add({id,title,text,icon,minAge,onClick})` · `remove(id)` |
| `m.events` | `add(eventDef)` — see below |
| `m.settings` | `add(def)` · `get(id)` · `set(id, v)` · `open()` |
| `m.stats` | `define(def)` · `get` · `set` · `add` · `list()` · `open()` |
| `m.inventory` | `add(id,n)` · `remove(id,n)` · `count(id)` · `has(id,n)` · `list()` · `clear()` |
| `m.achievements` | `add(def)` · `unlock(id)` · `has(id)` · `list()` · `check()` |
| `m.later(years, name, data)` · `m.onLater(name, fn)` · `m.every(years, fn)` | Time |
| `m.store` | `get(key, default)` · `set` · `remove` · `keys()` — all lives |
| `m.life` | `get(key, default)` · `set(key, value)` — this life |
| `m.defineState(name, fn)` | Your own boolean state |
| `m.is`, `m.has(...names)` | Boolean states |
| `m.wrap(name, fn)` | Wrap a game function (undone on switch-off) |
| `m.css(text)` · `m.timer(fn, ms, repeat?)` · `m.cleanup(fn)` | Things that get cleaned up for you |
| `m.command(name, fn, help)` | Console command: `fn(argsArray, rawLine)` returns text |
| `m.share(obj)` | Publish code for other mods |
| `m.say(html)` · `m.notice(...)` · `m.card(opts)` | Shortcuts to `game.*` |
| `m.log(...)` | `console.log` with your id in front |
| `m.game`, `m.ui`, `m.lib`, `m.api` | Helpers |
| `m.enable()` · `m.disable()` · `m.dispose()` | Manual control |

### Events

Listen with `m.on(name, fn)`. `fn(data, name)`.

| Event | Data | When |
|---|---|---|
| `ready` | – | The game is ready |
| `beforeAge` | `{ age }` | The age button was pressed, before the year passes |
| `age` | `{ age }` | A birthday happened |
| `life` | `{ id }` | A new or loaded life started |
| `death` | `{ age, cause }` | The player is dying (fires first, then the game continues) |
| `money` | `{ from, to }` | Cash changed |
| `stat` | `{ name, from, to }` | Happiness, Health, Smarts or Looks changed |
| `state` · `state:<name>` | `{ name, value }` · `{ value }` | A [boolean state](#boolean-states) flipped |
| `render` | – | The main stats were redrawn |
| `menu` · `activities` | – | Main Menu / Activities finished drawing |
| `screen` | `{ title }` | A `ui.screen` opened |
| `event` | `{ id, choice }` | The player answered a mod life event |
| `item` | `{ mod, id, count, delta }` | An inventory changed |
| `modstat` | `{ mod, id, from, to }` | A custom stat changed |
| `achievement` | `{ mod, id }` | An achievement unlocked |
| `setting` | `{ mod, id, value, old }` | A setting changed |
| `modLoaded` | `{ id }` | A mod finished its setup |

`money` / `stat` / `state` events are checked whenever the game redraws its stats, so several quick changes may arrive as one.

### Life event definition

```js
m.events.add({
  id: "…",                // unique in your mod
  title: "…",
  text: "…",              // string or (ctx) => string
  tag: "Event", icon: "emoji/1f45b.png", brick: false, green: false,
  minAge: 0, maxAge: 120,
  chance: 0.15,           // 0–1 per birthday, or ({state, age}) => 0–1
  when: ({ state, age }) => true,
  once: true,
  choices: [{ label, effect: { money, stats }, log, result, run(ctx), when(ctx) }],
});
```

Without `choices` the event shows a single OK button.

### Settings definition

```js
m.settings.add({ id, type: "toggle" | "number" | "choice" | "text", title, text, default,
                 min, max,                        // number
                 options: ["a", "b"] /* or [{ value, label }] */,   // choice
                 onChange: (value, old) => {} });
```

Tapping a toggle flips it, a choice cycles to the next option, number/text open an input dialog.

### Custom stat and achievement definitions

```js
m.stats.define({ id, name, start: 50, min: 0, max: 100, color: "#a855f7" });
m.achievements.add({ id, title, text, when: ({ state, age, is }) => bool });   // omit `when` to unlock by hand
```

### `game`

| Member | Description |
|---|---|
| `state` | The raw game state (read freely, change carefully) |
| `age`, `alive`, `money` | Shortcuts |
| `player` | `{ first, last, age, gender, country, city, money, era }` |
| `family`, `children`, `spouse` | People data from the save |
| `addMoney(n, why?)` · `setMoney(n)` | Change cash (stats redraw automatically) |
| `stat(name)` · `addStat(name, d)` · `setStat(name, v)` | `Happiness`, `Health`, `Smarts`, `Looks`, clamped 0–100 |
| `refresh()` | Redraw the stats |
| `say(html)` | Add a life log line |
| `notice(title, text, onOk, force)` | Game popup |
| `card({ tag, title, lead, iconSrc, choices:[[label, fn]], rows, ok, close, green, brick })` | Event card with choices |
| `confirm(title, text, onYes)` | The game's yes/cancel dialog |
| `play(sound)` | A game sound name such as `"choice"` |
| `unlockAchievement(name, text)` | Show the achievement banner |
| `save()` | Save the life now (returns a promise) |
| `whenClear(fn)` | Run `fn` once no popup is open |
| `ageUp()` | Press the age button |
| `is`, `flags()`, `has(...)`, `defineState(name, fn)` | States |

### Boolean states

`game.is.<name>` (also `m.is.<name>`) are read-only getters that always give `true` or `false`. `m.has("rich", "married")` is
true only if **all** listed states are true. `game.flags()` returns every state as one object.

| Group | States |
|---|---|
| Life | `alive` `dead` `baby` (<2) `toddler` (2–4) `child` (<13) `teen` (13–17) `adult` (18+) `youngAdult` (18–29) `middleAged` (40–64) `senior` (65+) `elderly` (80+) `centenarian` (100+) `male` `female` `oldEra` (1800s) |
| School / work | `student` `inCollege` `hasDegree` `employed` `unemployed` `retired` `inMilitary` |
| Money | `broke` (<$100) `inDebt` `wellOff` ($100K+) `rich` / `millionaire` ($1M+) `multiMillionaire` ($10M+) `billionaire` `homeless` `ownsBusiness` `hasCar` `hasLicense` |
| People | `married` `single` `hasExes` `hasKids` `hasPets` `royal` `famous` |
| Trouble | `inPrison` `hasRecord` `felon` `inCartel` `inMafia` `inPolitics` `addicted` |
| Stats | `happy` (80+) `depressed` (<20) `healthy` (80+) `sick` (<30) `dying` (<10) `smart` (80+) `genius` (95+) `dumb` (<20) `attractive` (80+) `ugly` (<20) |

A few states read game data whose exact shape can vary (`student`, `inMilitary`, `inPolitics`). Treat them as good hints,
and test them in your game version before depending on them for something important.

Your own state: `m.defineState("cursed", (s) => !!s.modData?.["my-mod"]?.cursed)`.

### `ui`

| Member | Description |
|---|---|
| `screen({ title, sub, back, sections })` | Full themed screen. `sections: [{ title, rows: [{ id, icon, title, text, onClick, disabled, chev }], html }]`. `back` is the back-button handler (default: close) |
| `close()` | Close the screen |
| `toast(text, ms)` | Small message that fades |
| `ask({ title, text, buttons, input })` | Dialog → `Promise<{ index, label, value } \| null>` |
| `yesNo(title, text, yes?, no?)` | → `Promise<boolean>` |
| `prompt(title, text, value?, type?)` | → `Promise<string \| null>` (`type` can be `"number"`) |
| `choose(title, text, labels)` | → `Promise<index \| -1>` |
| `bar(0–100, color?)` | HTML for a progress bar |
| `css(text, id?)` | Add a `<style>` (use `m.css` inside a mod so it's cleaned up) |

All text passed to `screen` rows is HTML-escaped for you. `sections[].html` is **not**: escape it yourself.

### `lib`

`rint(a, b)` · `chance(p)` · `pick(array)` · `weighted(items, weightFnOrKey)` · `shuffle(array)` · `seed(str)` (a repeatable random
function) · `clamp(v, lo, hi)` · `usd(n)` ("$1,234") · `compact(n)` ("$2.5M") · `ordinal(n)` ("22nd") · `plural(n, "item", "items"?)` ·
`tpl("Hi {first}, {a.b}", vars)` · `uid()` · `esc(text)`.

### Console commands

From the browser console: `NABLOO.exec("help")`.
Built in: `help` · `money [n]` · `stat <Name> [v]` · `age [n]` · `flags` · `mods`. Add your own with `m.command`.

---

## Recipes

**Do something only once per life**
```js
if (!m.life.get("done")) { m.life.set("done", true); /* … */ }
```

**Count something across all lives**
```js
m.store.set("runs", m.store.get("runs", 0) + 1);
```

**Weighted random outcome**
```js
const r = m.lib.weighted([{ t: "win", w: 1 }, { t: "lose", w: 3 }], "w");
```

**Confirm before spending**
```js
if (await m.ui.yesNo("Buy it?", `This costs ${m.lib.usd(500)}.`)) m.game.addMoney(-500);
```
(Put `async` before the function that uses `await`.)

**React to a specific milestone**
```js
m.on("state:millionaire", ({ value }) => value && m.say("<b>I made my first million.</b>"));
```

**Run code once the game has loaded even outside a mod**
```js
NABLOO.ready(() => console.log("game is up"));
```

**Add your own styling**
```js
m.css(".my-badge{background:var(--blue);color:#fff;border-radius:8px;padding:2px 6px}");
```
The game exposes theme variables such as `--blue`, `--green`, `--red`; dark mode adds `.phone.dark`.

**Show a custom screen and come back to the menu**
```js
m.api.ui.screen({ title: "MY SCREEN", back: () => openMainMenu(), sections: [] });
```

**Make a mod optional for another mod**
```js
if (NABLOO.has("some-mod")) NABLOO.whenMod("some-mod", (lib) => lib.doThing());
```

---

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `NABLOO is not defined` | The API isn't loaded. Add `nabloo-mod-api.standalone.js` first. |
| I edited my mod but nothing changed | Custom Mod Sources stores a snapshot. Remove the mod and add the file again. |
| Menu row doesn't appear | Rows are drawn when the Main Menu opens: close and reopen it. Check the id is unique. |
| Row appears twice | Two copies of the mod are loaded, or you called `menu.add` outside `setup`. |
| A life event never shows | Only one mod event shows per birthday, each only once per life. Lower `minAge`, raise `chance`, or set `once: false` while testing. |
| `m.is.something` is always `false` | There is no life loaded yet, or the state depends on data your game version doesn't store. Check `NABLOO.exec("flags")`. |
| `m.wrap("x", …)` warns "not a game function" | Only functions declared with `function` can be wrapped. Constants such as `say` cannot: use `game.*`. |
| My data disappeared | `m.life` data belongs to one life. Use `m.store` for things that outlive a life. |
| Something throws | Errors in listeners are caught and logged as `[NABLOO] …`: open the browser console to read them. |

---

## Good practice

* **Everything inside `setup`.** That's what lets the player switch your mod off and on.
* **Use `m.*` helpers** rather than raw `addEventListener`, `setTimeout`, `document.head.append`: they're cleaned up for you.
* **Escape text** you didn't write (names from the save, text from players) with `m.lib.esc()` before putting it in HTML.
* **Keep saved data small.** `m.life` and `m.store` go to localStorage/IndexedDB-backed saves.
* **Don't depend on game internals.** If the API doesn't cover something you need, open an issue: it's better to add it here than to break on the next game update.
* **Pick a unique id** (`yourname-modname`) so you don't clash with other mods.
* **Version your mod** and use `meta.migrate` to upgrade saved data.
* **Call `NABLOO.require({ api: 1 })`** at the top of mods that need a given API level.

## Compatibility and versioning

`NABLOO.api` is the API level. It only goes up, and existing features aren't removed within a level. `NABLOO.version` is the
library version (semver). Mods written for level 1 will keep working on higher levels.

## Files

| File | What it is |
|---|---|
| `mod-api.js` | The API |
| `nabloo-mod-api.standalone.js` | Same API as a mod file: add it first in **Main Menu → Custom Mod Sources** |
| `examples/01…07-*.js` | The seven tutorial mods above, ready to load |
| `examples/example-api-mod.js` | Two compact example mods that touch most of the API |

Mods are run with full access to the page. Only load code you trust.
