import { expect, test } from "@playwright/test";
import { VIEWS, activeParagraph, loadSong, openView, sampleSong, seek, songs } from "./helpers.mjs";

const times = sampleSong.times.calibrated;

for (const [name, view] of Object.entries(VIEWS)) {
  test.describe(name, () => {
    test("la letra sigue las marcas de tiempo al saltar por el audio", async ({ page }) => {
      await openView(page, view);
      await loadSong(page, view, sampleSong);

      for (let index = 0; index < times.length; index++) {
        const end = times[index + 1] ?? times[index] + 1;
        await seek(page, (times[index] + end) / 2);
        await expect.poll(() => activeParagraph(page, view)).toEqual([index]);
        await expect(page.locator(view.progress)).toHaveText(`${index + 1}/${sampleSong.paragraphs.length}`);
      }
    });

    test("reproducir avanza al párrafo siguiente y Stop vuelve al inicio", async ({ page }) => {
      await openView(page, view);
      await loadSong(page, view, sampleSong);
      await seek(page, times[2] - 1);
      await expect.poll(() => activeParagraph(page, view)).toEqual([1]);

      await page.locator("#playBtn").click();
      await expect.poll(() => activeParagraph(page, view)).toEqual([2]);
      const position = await page.evaluate(() => document.getElementById("audio").currentTime);
      expect(position).toBeGreaterThanOrEqual(times[2]);
      expect(position).toBeLessThan(times[2] + 1.5);

      await page.locator("#stopBtn").click();
      await expect.poll(() => activeParagraph(page, view)).toEqual([0]);
      expect(await page.evaluate(() => document.getElementById("audio").paused)).toBe(true);
    });

    test("la pantalla completa muestra el párrafo actual y el siguiente", async ({ page }) => {
      await openView(page, view);
      await loadSong(page, view, sampleSong);
      await page.locator("#openFullscreenBtn").click();
      await seek(page, times[1] + 0.1);
      await expect(page.locator(".fullscreen-current")).toHaveText(sampleSong.paragraphs[1]);
      await expect(page.locator(".fullscreen-next")).toHaveText(sampleSong.paragraphs[2]);

      await seek(page, times[3] + 0.1);
      await expect(page.locator(".fullscreen-current")).toHaveText(sampleSong.paragraphs[3]);
      await expect(page.locator("#fullscreenParagraph > *")).toHaveCount(2);
    });

    test("un audio con # en el nombre se puede reproducir", async ({ page }) => {
      const song = songs.find((entry) => entry.audioUrl.includes("#"));
      test.skip(!song, "no hay ninguna canción así en el catálogo");
      await openView(page, view);
      await loadSong(page, view, song);
      expect(await page.evaluate(() => document.getElementById("audio").duration)).toBeGreaterThan(1);
    });

    test("los textos del catálogo se muestran como texto, no como HTML", async ({ page }) => {
      const payload = '<img src=x onerror="window.injected=true">';
      await page.route("**/catalog/canciones.json", (route) =>
        route.fulfill({
          json: {
            categories: [{ id: "c", title: payload }],
            songs: [{ ...sampleSong, id: "x", title: payload, category: "c", categoryTitle: payload, paragraphs: [payload, payload], times: { calibrated: [0, 1] } }]
          }
        })
      );
      await openView(page, view);
      await loadSong(page, view, { id: "x", paragraphs: [payload, payload] });
      await page.locator("#openFullscreenBtn").click();
      await expect(page.locator(".fullscreen-current")).toHaveText(payload);
      await expect(page.locator(`${view.catalog} .playlist-item-title`)).toHaveText(payload);
      expect(await page.locator("img").count()).toBe(0);
      expect(await page.evaluate(() => window.injected)).toBeUndefined();
    });
  });
}

test("los textos de ayuda mantienen las etiquetas <kbd> y <code> en cada idioma", async ({ page }) => {
  await openView(page, VIEWS.app);
  for (const [lang, key] of [["val", "Espai"], ["en", "Space"], ["es", "Espacio"]]) {
    await page.locator(`.lang-btn[data-lang="${lang}"]`).click();
    await expect(page.locator("#calibHelp kbd")).toHaveText(key);
    await expect(page.locator("#calibHelp")).not.toContainText("<");
  }

  await openView(page, VIEWS.publicadas);
  for (const lang of ["val", "en", "es"]) {
    await page.locator(`.lang-btn[data-lang="${lang}"]`).click();
    await expect(page.locator(".subtitle code")).toHaveText("catalog/canciones.json");
    await expect(page.locator(".subtitle")).not.toContainText("<");
  }
});

test("la calibración con la barra espaciadora marca el tiempo de cada párrafo", async ({ page }) => {
  await openView(page, VIEWS.app);
  await loadSong(page, VIEWS.app, sampleSong);
  await page.locator("#openToolsModalBtn").click();
  await page.locator("#clearTimesBtn").click();
  await page.locator("#closeToolsModalBtn").click();
  await page.evaluate(() => document.activeElement?.blur());

  const savedTimes = () => page.evaluate(() => JSON.parse(localStorage.getItem("karaokeProjectStateV1")).calibratedTimes);
  await page.evaluate(() => document.getElementById("audio").play());
  await page.keyboard.press("Space");
  await expect.poll(async () => (await savedTimes()).length).toBe(1);
  await page.waitForTimeout(700);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await savedTimes()).length).toBe(2);

  const [first, second] = await savedTimes();
  expect(second - first).toBeGreaterThan(0.5);
  await expect.poll(() => activeParagraph(page, VIEWS.app)).toEqual([1]);
});

test("ninguna vista pide recursos a otros dominios", async ({ page }) => {
  const external = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.hostname !== "localhost") external.push(url.href);
  });
  await openView(page, VIEWS.app);
  expect(await page.evaluate(() => typeof window.JSZip)).toBe("function");
  await openView(page, VIEWS.publicadas);
  expect(external).toEqual([]);
});
