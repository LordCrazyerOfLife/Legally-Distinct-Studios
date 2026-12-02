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
