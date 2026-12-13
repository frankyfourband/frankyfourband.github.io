// 404-Seite: zeigt einen zufälligen Spruch statt immer des ersten
const sprueche = [...document.querySelectorAll(".sprueche li")];
const wahl = Math.floor(Math.random() * sprueche.length);
sprueche.forEach((li, i) => (li.hidden = i !== wahl));
