const fs = require("node:fs"),
  path = require("node:path");
function decks(folder, examples = require("./examples.json")) {
  return fs
    .readdirSync(folder)
    .filter((n) => /^\d\d_.+\.txt$/i.test(n))
    .sort()
    .map((file) => {
      const name = file.slice(3, -4).replaceAll("_", " "),
        code = file.slice(0, 2);
      const seen = new Set();
      const words = fs
        .readFileSync(path.join(folder, file), "utf8")
        .trim()
        .split(/\r?\n/)
        .flatMap((line, i) => {
          if (!line.trim()) return [];
          const m = line
            .trim()
            .match(/^([^\t]+)\t([^\t[]+?)(?:\s+\[([^\]]+)\])?(?:\s+— (.+))?$/);
          if (!m) throw Error(file + " · строка " + (i + 1));
          const [, ru, fr, ipa = "", example = ""] = m,
            id =
              code +
              "|" +
              fr.normalize().trim() +
              (example ? "|" + example : "");
          if (seen.has(id)) throw Error(file + " · повтор " + fr);
          seen.add(id);
          const separator = example ? ru.indexOf(" — ") : -1;
          const usage =
            examples[id] ??
            (example
              ? [example, separator < 0 ? "" : ru.slice(separator + 3)]
              : undefined);
          return [
            {
              id,
              ru: separator < 0 ? ru : ru.slice(0, separator),
              fr,
              ipa,
              example: example ? usage[0] : "",
              usage,
            },
          ];
        });
      if (!words.length) throw Error(file + " пуст");
      return { name: name[0].toUpperCase() + name.slice(1), code, words };
    });
}
module.exports = { decks };
