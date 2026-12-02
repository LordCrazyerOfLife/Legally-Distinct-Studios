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
