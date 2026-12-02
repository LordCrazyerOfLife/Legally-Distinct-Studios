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
