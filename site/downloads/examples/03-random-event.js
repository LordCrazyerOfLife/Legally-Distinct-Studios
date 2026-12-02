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
