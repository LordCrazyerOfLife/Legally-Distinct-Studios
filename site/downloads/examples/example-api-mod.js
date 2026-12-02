/* Example mod written against the NaBlooLife Modding API (window.NABLOO).
 * Add it from Main Menu > Custom Mod Sources. It shows every part of the API in a few lines.
 */
NABLOO.mod({ id: "example-api", name: "API Example", version: "1.0.0" }, (m) => {
  const { lib, game } = m;

  // 1. a Main Menu row (goes in the "Mods" section)
  m.menu.add({
    id: "hello",
    title: "API Example",
    text: "Open the example screen",
    onClick: () =>
      m.api.ui.screen({
        title: "API EXAMPLE",
        sections: [
          {
            title: "Try it",
            rows: [
              { title: "Give me $1,000", text: "game.addMoney", onClick: () => (game.addMoney(1000, "Example mod"), m.notice("Done", "Added $1,000.", null, true)) },
              { title: "Boost Happiness", text: "game.addStat", onClick: () => game.addStat("Happiness", 10) },
              { title: "Times opened", text: String(m.store.get("opened", 0)), onClick: () => m.store.set("opened", m.store.get("opened", 0) + 1) },
            ],
          },
        ],
      }),
  });

  // 2. a row inside Activities (locked until age 10)
  m.activities.add({ id: "lemonade", title: "Lemonade Stand", text: "Earn a few dollars", minAge: 10, onClick: () => {
    const cash = lib.rint(5, 40);
    game.addMoney(cash, "Lemonade stand");
    m.notice("Lemonade Stand", `You sold lemonade and made ${lib.usd(cash)}.`, null, true);
  } });

  // 3. a random life event, offered after birthdays
  m.events.add({
    id: "found-wallet",
    title: "Lost Wallet",
    text: "You find a wallet on the sidewalk with $200 inside.",
    tag: "Event",
    minAge: 12,
    chance: 0.1,
    choices: [
      { label: "Keep it", effect: { money: 200, stats: { Happiness: 3 } }, log: "I kept a wallet I found." },
      { label: "Hand it in", effect: { stats: { Happiness: 5, Smarts: 1 } }, result: "The owner is very grateful." },
    ],
  });

  // 4. react to the game
  m.on("age", ({ age }) => age % 10 === 0 && m.say(`<i>Decade ${age / 10} — example mod says hi.</i>`));
  m.on("death", () => m.log("RIP"));
  m.on("money", ({ from, to }) => to - from >= 100000 && m.log("big payday!"));
});

// ---- more of the API (settings, stats, inventory, achievements, scheduling, commands) ----
NABLOO.mod({ id: "example-api-2", name: "API Example 2", version: "1.0.0" }, (m) => {
  m.settings.add({ id: "allowance", type: "number", title: "Yearly allowance", text: "Dollars each birthday", min: 0, max: 5000, default: 50 });
  m.settings.add({ id: "chatty", type: "toggle", title: "Chatty log", default: true });
  m.stats.define({ id: "karma", name: "Karma", start: 50 });
  m.achievements.add({ id: "saver", title: "Saver", text: "Reach $10,000", when: ({ state }) => state.money >= 10000 });
  m.defineState("saverType", (s) => s.money >= 10000 && s.age < 30);

  m.on("age", () => {
    m.game.addMoney(m.settings.get("allowance"));
    if (m.settings.get("chatty")) m.say("<i>Allowance received.</i>");
    if (m.is.adult && m.lib.chance(0.2)) m.stats.add("karma", m.lib.rint(-3, 3));
  });
  m.menu.add({ id: "karma", title: "Karma", text: () => `Now ${m.stats.get("karma")}`, onClick: m.stats.open });
  m.command("gift", ([n]) => (m.inventory.add("gift", +n || 1), `gifts: ${m.inventory.count("gift")}`), "gift [n] — add gifts");
  m.later(5, "reminder", "five years on");
  m.onLater("reminder", (txt) => m.ui.toast(`Reminder: ${txt}`));
});
