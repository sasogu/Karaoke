const APP_CACHE_VERSION = "1.1.20";
const CACHE_PREFIX = "karaoke-pwa";
const STATIC_CACHE = `${CACHE_PREFIX}-static-${APP_CACHE_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}-runtime-${APP_CACHE_VERSION}`;

const CATALOG_URL = new URL("./catalog/canciones.json", self.location.href).href;

const APP_SHELL = [
  "./",
  "./index.html",
  "./publicadas/",
  "./publicadas/index.html",
  "./publicadas/publicadas.css",
  "./publicadas/publicadas.js",
  "./style.css",
  "./shared.js",
  "./app-storage.js",
  "./app.js",
  "./vendor/jszip-3.10.1.min.js",
  "./manifest.webmanifest",
  "./catalog/canciones.json",
  "./icons/icon-192.svg",
  "./icons/icon-512.svg"
];

self.addEventListener("install", (event) => {
  // "reload" evita guardar copias antiguas de la caché HTTP del navegador.
  const requests = APP_SHELL.map((url) => new Request(url, { cache: "reload" }));
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(requests)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([cleanupOldCaches(), self.clients.claim()])
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "GET_CACHE_VERSION") {
    event.ports?.[0]?.postMessage({ type: "CACHE_VERSION", version: APP_CACHE_VERSION });
    return;
  }

  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (event.data?.type === "CLEAR_RUNTIME_CACHE") {
    event.waitUntil(caches.delete(RUNTIME_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(request, url));
    return;
  }

  // El catálogo cambia al publicar canciones: con conexión, siempre el más reciente.
  if (url.href === CATALOG_URL) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});

async function cleanupOldCaches() {
  const keys = await caches.keys();
  const expected = new Set([STATIC_CACHE, RUNTIME_CACHE]);

  await Promise.all(
    keys
      .filter((key) => key.startsWith(`${CACHE_PREFIX}-`) && !expected.has(key))
      .map((key) => caches.delete(key))
  );
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      const runtime = await caches.open(RUNTIME_CACHE);
      runtime.put(request, response.clone());
    }
    return response;
  } catch {
    return (await matchCached(request)) || Response.error();
  }
}

// Sin conexión solo se sirven las dos vistas de la app; cualquier otra dirección
// muestra el error normal del navegador en lugar de una página que no le corresponde.
async function navigate(request, url) {
  const page = getAppPage(url);

  try {
    const response = await fetch(request);
    if (page && isCacheableResponse(response)) {
      // Clave sin parámetros: los enlaces ?song=... comparten la misma copia.
      const runtime = await caches.open(RUNTIME_CACHE);
      runtime.put(page, response.clone());
    }
    return response;
  } catch {
    if (url.pathname === new URL("./publicadas", self.location.href).pathname) {
      return Response.redirect(new URL(`./publicadas/${url.search}`, self.location.href).href);
    }
    return (page && (await matchCached(page))) || Response.error();
  }
}

function getAppPage(url) {
  const root = new URL("./", self.location.href).pathname;
  if (url.pathname === root || url.pathname === `${root}index.html`) return "./index.html";
  if (url.pathname === `${root}publicadas/` || url.pathname === `${root}publicadas/index.html`) {
    return "./publicadas/index.html";
  }
  return null;
}

async function matchCached(request) {
  const runtime = await caches.open(RUNTIME_CACHE);
  const precache = await caches.open(STATIC_CACHE);
  return (await runtime.match(request)) || (await precache.match(request));
}

async function staleWhileRevalidate(request) {
  const runtime = await caches.open(RUNTIME_CACHE);
  const cached = await matchCached(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (isCacheableResponse(response)) {
        runtime.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    networkPromise.catch(() => undefined);
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) return networkResponse;

  return fetch(request);
}

function isCacheableResponse(response) {
  return response && response.ok && response.status === 200 && response.type === "basic";
}
