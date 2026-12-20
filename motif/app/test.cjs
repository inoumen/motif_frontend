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
    assert.equal(await count(".tile"), 31);
    const [n, audio] = await w.evaluate(async () => [
      (await window.motif.load()).sets.flatMap((d) => d.words).length,
      (await window.motif.audio("Bonjour, ça va ?")).length,
    ]);
    console.log({ n, audio });
    assert.equal(n, 2860);
    assert(audio > 9000);
    await w.screenshot({ path: ".test-home.png" });
    await click("Начать учить");
    await w.locator(".config .primary").click();
    await w.locator('[title="Избранное"]').first().click();
    await click("Показать ответ");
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
      Object.values((await window.motif.load()).progress).find(x => x.star)
    );
    assert(again.count >= 2 && again.card.reps >= 2);
    await click("Тёмная тема");
    await click("Мои темы");
    await w.locator(".search input").fill("предлоги");
    await w.locator(".tile").click();
    assert.equal(await count(".word"),45);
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
    assert.equal(await count(".line"), 32);
    console.log("saved OK");
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
