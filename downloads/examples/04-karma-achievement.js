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
