const fs = require("node:fs");
const path = require("node:path");
const { decks } = require("../app/data.cjs");

const root = path.resolve(__dirname, "..");
const directory = path.join(root, "samples");
const output = path.join(root, "app", "examples.json");
const size = 250;
// Keep the original JSON order, followed by examples embedded in the TXT files.
const words = decks(path.join(root, "topics"), {}).flatMap(
  (deck) => deck.words,
);
const ids = [
  ...words.filter((w) => !w.example),
  ...words.filter((w) => w.example),
].map((w) => w.id);
if (new Set(ids).size !== ids.length)
  throw Error("Повтор идентификатора в словарях");
const files = Array.from(
  { length: Math.ceil(ids.length / size) },
  (_, i) => String(i + 1).padStart(2, "0") + ".json",
);
const extra = fs
  .readdirSync(directory)
  .filter((name) => /\.json$/i.test(name) && !files.includes(name));
if (extra.length) throw Error("Лишние файлы в samples: " + extra.join(", "));

const rows = [];
for (const [index, file] of files.entries()) {
  const raw = fs
    .readFileSync(path.join(directory, file), "utf8")
    .replace(/^\uFEFF/, "");
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw Error(file + ": " + error.message);
  }
  const expected = ids.slice(index * size, (index + 1) * size);
  if (
    !data ||
    Array.isArray(data) ||
    typeof data !== "object" ||
    Object.keys(data).length !== expected.length
  )
    throw Error(file + ": ожидается записей: " + expected.length);
  // JSON.parse silently accepts duplicate keys. Count key tokens outside strings.
  const tokens = raw.match(/"(?:[^"\\]|\\.)*"\s*:?/g) || [];
  if (tokens.filter((token) => token.endsWith(":")).length !== expected.length)
    throw Error(file + ": повтор ключа или вложенный объект");
  for (const id of expected) {
    const pair = data[id];
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every(
        (s) => typeof s === "string" && s.trim() && !/[\r\n\t]/.test(s),
      )
    )
      throw Error(file + ": отсутствует ключ или неверная пара FR/RU: " + id);
    rows.push("  " + JSON.stringify(id) + ": " + JSON.stringify(pair));
  }
}
const result = "{\n" + rows.join(",\n") + "\n}\n";
if (
  !fs.existsSync(output) ||
  fs.readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== result
) {
  fs.writeFileSync(output + ".tmp", result);
  fs.renameSync(output + ".tmp", output);
}
console.log(
  files.length + " модулей → app/examples.json (" + rows.length + " примеров)",
);
