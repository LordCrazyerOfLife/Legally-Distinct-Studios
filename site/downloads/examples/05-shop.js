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
