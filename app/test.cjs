const { _electron } = require("playwright-core"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
(async () => {
  const folder = fs.mkdtempSync(path.resolve(".test-run-"));
  const packaged = process.argv.includes("--packaged");
  const buildDir = process.env.MOTIF_BUILD_DIR || "release";
  const resources = packaged
    ? path.resolve(buildDir, "win-unpacked/resources")
    : path.resolve(".");
  const { DatabaseSync } = require("node:sqlite");
  const profile = path.join(folder, "motif.sqlite");
  const db = new DatabaseSync(profile);
  db.exec("CREATE TABLE data(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
  db.prepare("INSERT INTO data VALUES('folder', ?)").run(
    path.join(resources, "words"),
  );
  db.close();
  const env = { ...process.env, APPDATA: folder, LOCALAPPDATA: folder };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: packaged
      ? path.resolve(buildDir, "win-unpacked/Motif.exe")
      : require("electron"),
    args: [...(packaged ? [] : ["."]), "--user-data-dir=" + folder],
    env,
  });
  try {
    const w = await app.firstWindow();
    w.setDefaultTimeout(5000);
    w.on("pageerror", (e) => console.error("UI", e.message));
    const click = (t) => w.getByText(t, { exact: true }).first().click();
    const count = async (s) => w.locator(s).count();
    await w.waitForSelector(".tile");
    assert.equal(
      await w.evaluate(async () => (await window.motif.load()).warning),
      "",
    );
    const saved = new DatabaseSync(profile, { readOnly: true });
    assert.equal(
      saved.prepare("SELECT v FROM data WHERE k='folder'").get().v,
      path.join(resources, "topics"),
    );
    saved.close();
    assert.equal(await count(".tile"), 41);
    await w.waitForFunction(() =>
      [...document.querySelectorAll(".tile img")].every((img) => img.complete),
    );
    assert.equal(
      await w
        .locator(".tile img")
        .evaluateAll(
          (images) => images.filter((img) => img.naturalWidth > 0).length,
        ),
      41,
    );
    const [n, audio] = await w.evaluate(async () => [
      (await window.motif.load()).sets.flatMap((d) => d.words).length,
      (await window.motif.audio("Bonjour, ça va ?")).length,
    ]);
    console.log({ n, audio });
    assert.equal(n, 4090);
    const added = await w.evaluate(async () =>
      (await window.motif.load()).sets
        .slice(31)
        .map((d) => [d.code, d.words.filter((x) => x.ipa.trim()).length]),
    );
    assert.deepEqual(
      added,
      [150, 150, 120, 200, 100, 100, 80, 80, 150, 100].map((size, i) => [
        String(i + 32),
        size,
      ]),
    );
    assert(
      await w.evaluate(async () =>
        (await window.motif.load()).sets
          .flatMap((d) => d.words)
          .every(
            (x) => x.usage?.length === 2 && x.usage.every((t) => t.trim()),
          ),
      ),
    );
    assert(audio > 9000);
    await w.screenshot({ path: ".test-home.png" });
    await click("Начать учить");
    assert.equal(await count(".deck-progress"), 1);
    assert.match(
      await w.locator(".deck-meter").innerText(),
      /Пройдено 0 из \d+/,
    );
    assert.equal(await count(".word-status .new-word"), await count(".word"));
    assert.equal(await w.locator("select").first().inputValue(), "5");
    await w.locator(".word summary").first().click();
    await w.locator(".word .usage").first().waitFor();
    assert.equal(await count('.word [title="Копировать слово"]'), 0);
    assert.deepEqual(
      await w
        .locator(".word details[open] .usage button")
        .evaluateAll((items) => items.map((item) => item.title)),
      ["Озвучить пример", "Изменить пример", "Копировать пример"],
    );
    await w.locator(".config .primary").click();
    await w.locator('[title="Избранное"]').first().click();
    assert.equal(await count(".face .usage"), 0);
    assert.equal(
      await count(".stage .copy, .previous, .study input[type=checkbox]"),
      0,
    );
    await click("Показать ответ");
    assert.doesNotMatch(
      await w.locator(".study").innerText(),
      /Пройдено \d+ из/,
    );
    const checkGrades = async () => {
      const colors = await w
        .locator(".grades button")
        .evaluateAll((buttons) =>
          buttons.map((b) => getComputedStyle(b).color),
        );
      assert.equal(new Set(colors).size, 4);
    };
    await w.evaluate(() => {
      window.played = 0;
      const resume = AudioContext.prototype.resume;
      AudioContext.prototype.resume = async function () {
        AudioContext.prototype.resume = resume;
        await new Promise((resolve) => {
          window.releaseAudio = resolve;
        });
        return resume.call(this);
      };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args);
        window.played++;
      };
    });
    await w.locator('.face .usage [title="Озвучить пример"]').click();
    await w.waitForTimeout(200);
    assert.equal(await count(".spinner"), 0);
    await w.waitForSelector(".usage .spinner");
    await w.evaluate(() => window.releaseAudio());
    await w.waitForFunction(() => window.played === 1);
    await w.waitForSelector(".spinner", { state: "detached" });
    await w.keyboard.press("Shift+s");
    await w.waitForFunction(() => window.played === 2);
    await w.waitForTimeout(350);
    await checkGrades();
    assert.equal(await count(".face .usage"), 1);
    const shortcutGap = () =>
      w
        .locator(".shortcuts")
        .evaluate(
          (bar) =>
            bar.getBoundingClientRect().top -
            bar.parentElement.previousElementSibling.getBoundingClientRect()
              .bottom,
        );
    const gradeGap = await shortcutGap();
    assert.equal(gradeGap, 32);
    assert.deepEqual(
      await w
        .locator(".stage .speaker")
        .evaluateAll((icons) =>
          icons.map((icon) => icon.getBoundingClientRect().width),
        ),
      [23, 23],
    );
    await w.screenshot({ path: ".test-card.png" });
    await w.keyboard.press("1");
    await w.getByText("Backspace", { exact: true }).waitFor();
    assert.equal(await shortcutGap(), gradeGap);
    await w.screenshot({ path: ".test-back.png" });
    await w.keyboard.press("Backspace");
    assert.equal(await count(".previous"), 0);
    await click("Показать ответ");
    await w.keyboard.press("1");
    await w.keyboard.press("ArrowLeft");
    await click("Показать ответ");
    assert.equal(await count(".previous"), 0);
    assert.equal(await count('.stage .row [title="Копировать слово"]'), 1);
    await w.keyboard.press("1");
    await w.locator(".previous").click();
    await click("Показать ответ");
    await w.keyboard.press("1");
    await w.keyboard.press("Escape");
    for (const m of ["Тест", "Письмо", "Аудирование", "Артикли"]) {
      await click(m);
      if (m === "Аудирование") {
        await w.evaluate(() => {
          const resume = AudioContext.prototype.resume;
          AudioContext.prototype.resume = async function () {
            AudioContext.prototype.resume = resume;
            const firstFrame = new Promise(requestAnimationFrame);
            await firstFrame;
            window.firstListen = document.querySelector(".listen").textContent;
            return resume.call(this);
          };
        });
      }
      await w.locator(".config .primary").click();
      assert.equal(await shortcutGap(), gradeGap);
      if (m === "Аудирование") {
        await w.waitForFunction(() => window.firstListen);
        assert.equal(await w.evaluate(() => window.firstListen), "Подготовка…");
        await w.getByText("Прослушать ещё раз", { exact: true }).waitFor();
      }
      if (m === "Письмо") {
        await w.locator("form input").fill("zz");
        await click("Проверить");
      } else {
        assert.equal(await count(".choices button"), 4);
        await w.locator(".choices button").first().click();
      }
      await w.waitForSelector(".feedback");
      assert.equal(await shortcutGap(), gradeGap);
      assert.equal(await count(".feedback .usage"), 1);
      await click("Дальше");
      await w.keyboard.press("Escape");
      console.log(m, "OK");
    }
    await w.reload();
    await w.waitForSelector(".tile");
    const p = await w.evaluate(async () =>
      Object.values((await window.motif.load()).progress),
    );
    assert.equal(
      p.reduce((a, b) => a + (b.count || 0), 0),
      5,
    );
    assert(p.some((x) => x.star));
    await click("Избранное");
    await w.locator(".tile").first().click();
    await w.locator(".config .primary").click();
    await click("Показать ответ");
    await w.keyboard.press("3");
    await w.waitForSelector(".done");
    const again = await w.evaluate(async () =>
      Object.values((await window.motif.load()).progress).find((x) => x.star),
    );
    assert(again.count >= 2 && again.card.reps >= 2);
    await click("Тёмная тема");
    assert.equal(
      await w.evaluate(
        () => getComputedStyle(document.documentElement).colorScheme,
      ),
      "dark",
    );
    await click("Мои темы");
    await w.locator(".search input").fill("предлоги");
    await w.locator(".tile").click();
    assert.equal(await count(".word"), 45);
    await w.locator(".modes button").nth(2).click();
    await w.locator(".word-fr").first().click();
    await w.locator("form input").fill("a");
    await click("Проверить");
    await w.waitForSelector(".feedback.no");
    await click("Дальше");
    await click("Разобрать ошибки");
    await w.locator("form input").fill("à");
    await click("Проверить");
    await w.waitForSelector(".feedback.yes");
    await click("Статистика");
    assert.equal(await count(".line"), 42);
    await click("Мои темы");
    await w.locator(".search input").fill("глаголы с управлением");
    await w.locator(".tile").click();
    assert.equal(await count(".word"), 150);
    await w.locator(".word summary").first().click();
    assert.equal(
      await w.locator(".word .usage").first().innerText(),
      require("./examples.json")["33|penser à"].join("\n"),
    );
    await w.screenshot({ path: ".test-scroll.png" });
    await w.locator(".modes button").first().click();
    await w.locator(".config .primary").click();
    await click("Показать ответ");
    await w.waitForTimeout(350);
    await checkGrades();
    await w.screenshot({ path: ".test-dark.png" });
    await w.locator('.face [title="Изменить пример"]').click();
    await w.locator("dialog input[name=fr]").fill("Voici mon exemple.");
    await click("Сохранить");
    await w.waitForSelector('.face :text("Voici mon exemple.")');
    await w.evaluate(() => {
      navigator.clipboard.writeText = async (text) => {
        window.copied = text;
      };
    });
    await w.locator('.face [title="Копировать пример"]').click();
    assert.equal(await w.evaluate(() => window.copied), "Voici mon exemple.");
    await w.keyboard.press("Escape");
    assert(await w.getByText("Артикли", { exact: true }).isDisabled());
    await w.locator('[title="Удалить слово"]').first().click();
    await click("Удалить");
    await w.waitForFunction(
      () => document.querySelectorAll(".word").length === 149,
    );
    await w.locator('[title="Удалить тему"]').click();
    await click("Удалить");
    await w.waitForSelector(".tile");
    await w.reload();
    await w.waitForSelector(".tile");
    assert.equal(await count(".tile"), 40);
    assert(
      await w.evaluate(async () =>
        Object.values((await window.motif.load()).edits).some(
          (pair) => pair[0] === "Voici mon exemple.",
        ),
      ),
    );
    await click("Настройки");
    await click("Восстановить все удалённые темы и слова");
    await click("Мои темы");
    assert.equal(await count(".tile"), 41);
    console.log("saved OK");
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
