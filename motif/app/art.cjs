const fs = require("fs");
const { decks } = require("./data.cjs");
const words = decks("..").flatMap((d) => d.words);
const clean = (s) =>
  s
    .toLowerCase()
    .replace(/^(le |la |les |l'|un |une )/, "")
    .split(/[,(/]/)[0]
    .trim();
const art = {};
const icons = new Map();
for (const lang of ["fr", "ru"]) {
  const data = require("emojibase-data/" + lang + "/data.json");
  for (const e of data) {
    const name = e.hexcode.toLowerCase().replace(/-fe0f$/, "");
    if (fs.existsSync("node_modules/@twemoji/svg/" + name + ".svg"))
      icons.set(e.emoji.replaceAll("\ufe0f", ""), name);
  }
  for (const w of words) {
    const key = clean(w[lang]);
    if (!art[w.id] && key.length > 2) {
      const e = data.find((x) => x.label?.toLowerCase() === key);
      if (e) art[w.id] = icons.get(e.emoji.replaceAll("\ufe0f", ""));
    }
  }
}
for (const pair of "👶bébé 👦garçon 👧fille 🧒enfant 🧑adulte 👨homme 👩femme 👴grand-père 👵grand-mère 🐶chien 🐱chat 🐈chatte 🦁lion 🐻ours 🐷cochon 🐴cheval 🐰lapin 🐼panda 🍎pomme 🍌banane 🍞pain 🍰gâteau 🥩viande 🍗poulet 💧eau 🍷vin 🍵thé ☕café 🥚œuf 🍇raisin 🍓fraise 🥐croissant 🏠maison 🏢immeuble 🪟fenêtre 🛏lit 🚗voiture 🚲vélo 🚌bus 🚆train 🛫avion 🏫école 📚livres 📖livre 🏥hôpital ☀soleil 🌙lune ⭐étoile 🌳arbre 🌸fleur 🌧pluie ❄neige 🌊mer 🏔montagne 🌍terre 🏙ville ❤️amour 🧠cerveau 🫀cœur 👀yeux 👁œil 👂oreille 👃nez 👄bouche 🦷dent ✋main 🦶pied 👕t-shirt 👖jean 👗robe 💻ordinateur 📱téléphone 🖥écran 📷photo 🎮manette ⚽football 🎾tennis 🎵musique ⏰réveil 💶euro 🏦banque 🛒courses 🚦светофор 💇стрижка".split(
  " ",
)) {
  const [emoji, ...rest] = [...pair.replaceAll("\ufe0f", "")];
  for (const w of words)
    if ([clean(w.fr), clean(w.ru)].includes(rest.join("")))
      art[w.id] = icons.get(emoji);
}
for (const w of words) {
  if (w.fr === "le vélo") art[w.id] = "bike";
  if (w.fr === "le pull" && w.id.startsWith("19")) delete art[w.id];
  const key = w.id.slice(0, 3) + clean(w.fr);
  if (
    /^(09|31)\||^(05\|(pièce|cuisinière|prise électrique|escalier|bouilloire)|08\|terre|11\|mois|12\|langue|13\|avocat|19\|(clé|enregistrement)|20\|remise|25\|(casque|fourche)|30\|rendez-vous)$/.test(
      key,
    )
  )
    delete art[w.id];
  const fixes = {
    "03|taureau": "🐂",
    "04|bœuf": "🥩",
    "06|lunettes": "👓",
    "19|souris": "🖱",
    "26|souris": "🖱",
    "19|batterie": "🔋",
    "22|billet": "💶",
    "23|croix": "✝",
    "26|arc": "🏹",
    "17|courir": "🏃",
    "17|nager": "🏊",
    "17|dormir": "😴",
    "18|triste": "😢",
    "18|heureux": "😃",
    "18|rire": "😂",
    "18|colère": "😡",
    "24|balayer": "🧹",
    "27|cerveau": "🧠",
  };
  if (fixes[key]) art[w.id] = icons.get(fixes[key]);
}
fs.mkdirSync("public/art", { recursive: true });
for (const c of [
  ..."👪🫀🦊🥐🏡🧥🚆🌿🎨🔢⏰🎓💼⚽💊🏙🏃😊💻✨🧳🏦🕊🧹🚲🎮🧠📚🚦✂📍",
]) {
  const n = c.codePointAt(0).toString(16);
  fs.copyFileSync(
    "node_modules/@twemoji/svg/" + n + ".svg",
    "public/art/" + n + ".svg",
  );
}
for (const n of new Set(Object.values(art)))
  if (n && n !== "bike")
    fs.copyFileSync(
      "node_modules/@twemoji/svg/" + n + ".svg",
      "public/art/" + n + ".svg",
    );
const palette =
  "121212 ffffff e42d33 1759da 269344 ffdd21 ff8424 8837c6 ff84b5 969696 80492c e5d4b8 b680c9 80ccff 152d61 37cbbb 7d1938 fff4ce d6aa32 c2c7d0 b66b48 cfd3d6 f6e9e5 b6814e 89929c - ff2400 862060 c75b20 80452b ff776a caa2dc b7a4ec c69e13 858532 dc185e - - - - - - - 98df82 16592c ffd6e7 8c0c14 - - - 492486 8b8958 e92296 ff00ff c76b4e 78365f f3e0bb 693b25 009966 48263e ffa969 93e7c4 c01843 99002e 87c8fe c8e7ff 45494f 462918 fff6a8 badd21 0087db".split(
    " ",
  );
const original = decks("..").find((d) => d.code === "09");
const names =
  "noir,blanc,rouge,bleu,vert,jaune,orange,violet,rose,gris,marron,beige,mauve,bleu ciel,bleu marine,turquoise,bordeaux,crème,doré,argenté,cuivré,gris perle,nacré,bronze,métallique,transparent,écarlate,pourpre,roux,châtain,corail,lilas,lavande,moutarde,olive,framboise,vif,clair,sombre,foncé,mat,brillant,pastel,vert clair,vert foncé,rose clair,rouge foncé,la couleur,la nuance,?,indigo,kaki,fuchsia,magenta,terre cuite,prune,champagne,chocolat,émeraude,aubergine,abricot,menthe,cramoisi,carmin,bleu clair,bleu pâle,gris foncé,brun foncé,jaune pâle,vert citron,azur".split(
    ",",
  );
for (const w of original.words) {
  const color = palette[names.indexOf(clean(w.fr))];
  if (color && color !== "-") {
    art[w.id] = "color" + color;
    fs.writeFileSync(
      "public/art/color" + color + ".svg",
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect x="2" y="2" width="156" height="116" rx="26" stroke="#8888" fill="#' +
        color +
        '"/></svg>',
    );
  }
}
fs.writeFileSync("app/art.json", JSON.stringify(art, null, 2));
console.log("Illustrated", Object.keys(JSON.parse(JSON.stringify(art))).length);
