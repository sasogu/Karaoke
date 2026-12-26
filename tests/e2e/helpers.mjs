import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";

const catalog = JSON.parse(readFileSync(new URL("../../catalog/canciones.json", import.meta.url), "utf8"));

export const songs = catalog.songs;

// Una canción local con varios párrafos sincronizados sirve para todas las pruebas.
export const sampleSong = songs.find(
  (song) => song.audioUrl.startsWith("audio/") && song.times?.calibrated?.length >= 5 && song.paragraphs?.length >= 5
);

export const VIEWS = {
  app: { path: "/", catalog: "#remoteSongsView", lyrics: "#karaokeView", progress: "#progressIndicator" },
  publicadas: { path: "/publicadas/", catalog: "#catalogView", lyrics: "#lyricsView", progress: "#progress" }
};

export async function openView(page, view) {
  await page.goto(view.path);
  await expect(page.locator(`${view.catalog} button[data-id]`).first()).toBeVisible();
}

export async function loadSong(page, view, song) {
  await page.locator(`${view.catalog} button.secondary[data-id="${song.id}"]`).click();
  await expect(page.locator(`${view.lyrics} .paragraph`)).toHaveCount(song.paragraphs.length);
  await page.waitForFunction(() => document.getElementById("audio").readyState >= 1);
}

export async function seek(page, seconds) {
  await page.evaluate(async (time) => {
    const audio = document.getElementById("audio");
    await new Promise((resolve) => {
      audio.addEventListener("seeked", resolve, { once: true });
      audio.currentTime = time;
    });
  }, seconds);
}

export function activeParagraph(page, view) {
  return page
    .locator(`${view.lyrics} .paragraph`)
    .evaluateAll((nodes) => nodes.flatMap((node, index) => (node.classList.contains("active") ? [index] : [])));
}

// Registra el service worker, espera a que controle la página y corta la red.
export async function goOffline(page, context) {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
}
