import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../../shared.js", import.meta.url), "utf8");
const window = { location: { href: "https://example.org/Karaoke/", origin: "https://example.org" } };
vm.runInNewContext(source, { window, URL });
const shared = window.KaraokeShared;

// Los objetos creados dentro de vm tienen otro prototipo; se comparan como JSON.
const plain = (value) => JSON.parse(JSON.stringify(value));

test("formatTime da formato mm:ss y tolera valores no finitos", () => {
  assert.equal(shared.formatTime(0), "00:00");
  assert.equal(shared.formatTime(75.9), "01:15");
  assert.equal(shared.formatTime(NaN), "00:00");
});

test("parseParagraphs separa por líneas en blanco y limpia Markdown", () => {
  assert.deepEqual(plain(shared.parseParagraphs("# Título\r\n\r\n**Hola**\nmón\n\n\n- vers")), [
    "Título",
    "Hola\nmón",
    "vers"
  ]);
});

test("resolveAudioUrl resuelve rutas relativas y respeta las absolutas", () => {
  const baseUrl = "https://example.org/Karaoke/";
  assert.equal(shared.resolveAudioUrl("audio/a b.mp3", { baseUrl }), "https://example.org/Karaoke/audio/a%20b.mp3");
  assert.equal(shared.resolveAudioUrl("https://cdn.example/a.mp3", { baseUrl }), "https://cdn.example/a.mp3");
  assert.equal(shared.resolveAudioUrl("audio/## b.mp3", { baseUrl }), "https://example.org/Karaoke/audio/%23%23%20b.mp3");
  assert.equal(shared.resolveAudioUrl("", { baseUrl }), "");
});

test("normalizeCatalogSong conserva párrafos y tiempos", () => {
  const song = shared.normalizeCatalogSong({
    id: "x",
    title: "Tema",
    audioUrl: "audio/x.mp3",
    paragraphs: ["u", "dos"],
    times: { auto: [0, 1], calibrated: [0, 2.5] }
  });
  assert.deepEqual(plain(song.paragraphs), ["u", "dos"]);
  assert.deepEqual(plain(song.autoTimes), [0, 1]);
  assert.deepEqual(plain(song.calibratedTimes), [0, 2.5]);
  assert.equal(song.categoryId, "general");
});

test("normalizeCatalogSong descarta canciones sin título o sin audio", () => {
  assert.equal(shared.normalizeCatalogSong({ title: "Sin audio" }), null);
  assert.equal(shared.normalizeCatalogSong({ audioUrl: "audio/x.mp3" }), null);
  assert.equal(shared.normalizeCatalogSong(null), null);
});
