const { _electron } = require("playwright-core"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
(async () => {
  const folder = fs.mkdtempSync(path.resolve(".test-run-"));
  const packaged = process.argv.includes("--packaged");
  const env = { ...process.env, APPDATA: folder, LOCALAPPDATA: folder };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: packaged
      ? path.resolve("release/win-unpacked/Motif.exe")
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
    await w.locator(".word summary").first().click();
    await w.locator(".word .usage").first().waitFor();
    await w.locator(".config .primary").click();
    await w.locator('[title="Избранное"]').first().click();
    assert.equal(await count(".face .usage"), 0);
    await click("Показать ответ");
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
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args);
        window.played++;
      };
    });
    await w.locator(".face .usage button").click();
    await w.waitForFunction(() => window.played === 1);
    await w.keyboard.press("Shift+s");
    await w.waitForFunction(() => window.played === 2);
    await w.waitForTimeout(350);
    await checkGrades();
    assert.equal(await count(".face .usage"), 1);
    await w.screenshot({ path: ".test-card.png" });
    await w.keyboard.press("1");
    await w.keyboard.press("Escape");
    for (const m of ["Тест", "Письмо", "Аудирование", "Артикли"]) {
      await click(m);
      await w.locator(".config .primary").click();
      if (m === "Письмо") {
        await w.locator("form input").fill("zz");
        await click("Проверить");
      } else {
        assert.equal(await count(".choices button"), 4);
        await w.locator(".choices button").first().click();
      }
      await w.waitForSelector(".feedback");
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
    await w.locator(".word").first().locator("button").last().click();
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
    assert.match(
      await w.locator(".word .usage").first().innerText(),
      /réserver/,
    );
    await w.screenshot({ path: ".test-scroll.png" });
    await w.locator(".modes button").first().click();
    await w.locator(".config .primary").click();
    await click("Показать ответ");
    await w.waitForTimeout(350);
    await checkGrades();
    await w.screenshot({ path: ".test-dark.png" });
    console.log("saved OK");
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
