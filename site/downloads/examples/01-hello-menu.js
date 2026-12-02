// Tutorial 1 — a menu row that opens a popup.
NABLOO.mod({ id: "tut-hello", name: "Hello Mod", version: "1.0.0" }, (m) => {
  m.menu.add({
    id: "hello",
    title: "Hello Mod",
    text: "Say hello",
    onClick: () => m.notice("Hello!", `Hi ${m.game.player.first}, you are ${m.game.age} years old.`, null, true),
  });
});
