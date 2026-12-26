import { expect, test } from "@playwright/test";
import { VIEWS, goOffline, openView, songs } from "./helpers.mjs";

async function visitOnceAndGoOffline(page, context) {
  await openView(page, VIEWS.app);
  await goOffline(page, context);
}

async function expectSongs(page, view) {
  await expect(page.locator(`${view.catalog} button.secondary[data-id]`)).toHaveCount(songs.length);
}

test("tras una sola visita, las dos vistas funcionan sin conexión", async ({ page, context }) => {
  await visitOnceAndGoOffline(page, context);

  await page.goto("/");
  await expect(page.locator("#lyricsInput")).toBeVisible();
  await expectSongs(page, VIEWS.app);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".card")).borderRadius)).toBe("14px");

  await page.goto("/publicadas/");
  await expect(page.locator("#catalogFilter")).toBeVisible();
  await expectSongs(page, VIEWS.publicadas);
});

test("sin conexión, /publicadas sin barra final y los enlaces compartidos abren la vista pública", async ({ page, context }) => {
  await visitOnceAndGoOffline(page, context);
  const song = songs[3];

  await page.goto(`/publicadas?song=${song.id}`);
  expect(new URL(page.url()).pathname).toBe("/publicadas/");
  await expect(page.locator("#nowTitle")).toHaveText(song.title);

  await page.goto(`/publicadas/?song=${song.id}&fullscreen=1`);
  await expect(page.locator(".fullscreen-current")).toHaveText(song.paragraphs[0]);
});

test("la vista pública también queda disponible si solo se ha visitado ella", async ({ page, context }) => {
  await openView(page, VIEWS.publicadas);
  await goOffline(page, context);
  await page.reload();
  await expectSongs(page, VIEWS.publicadas);
});

test("sin conexión, una dirección desconocida no se sustituye por la app", async ({ page, context }) => {
  await visitOnceAndGoOffline(page, context);
  await expect(page.goto("/no-existe.html")).rejects.toThrow();
});

test("recargar el catálogo con conexión muestra las canciones nuevas a la primera", async ({ page, context }) => {
  await openView(page, VIEWS.app);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();
  await expectSongs(page, VIEWS.app);

  await context.route("**/catalog/canciones.json", (route) => route.fulfill({ json: { songs: songs.slice(0, 2) } }));
  await page.locator("#loadRemoteCatalogBtn").click();
  await expect(page.locator("#remoteSongsView button.secondary[data-id]")).toHaveCount(2);
});

test("sin conexión se puede exportar un proyecto a ZIP e importarlo", async ({ page, context }) => {
  await visitOnceAndGoOffline(page, context);
  await page.goto("/");
  await expectSongs(page, VIEWS.app);
  await page.locator("#lyricsInput").fill("Primer\n\nSegon\n\nTercer");
  await page.locator("#applyLyricsBtn").click();
  await page.locator("#openToolsModalBtn").click();

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#exportBtn").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  const zipPath = test.info().outputPath("proyecto.zip");
  await download.saveAs(zipPath);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#karaokeView .paragraph")).toHaveCount(0);
  await expectSongs(page, VIEWS.app);
  await page.locator("#importFile").setInputFiles(zipPath);
  await expect(page.locator("#karaokeView .paragraph")).toHaveText(["Primer", "Segon", "Tercer"]);
});
