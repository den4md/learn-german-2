/* Emitted with an integrity-checked list of this build's static resources. */
const config = __PWA_CONFIG__;
const assetUrls = new Set(config.assets.map(asset => new URL(asset.path, self.location.origin).href));
const indexUrl = new URL(`${config.base}index.html`, self.location.origin).href;

async function windows() {
  return (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(client => {
    const url = new URL(client.url);
    const resource = new URL(url.pathname, self.location.origin).href;
    return url.origin === self.location.origin && url.pathname.startsWith(config.base) && (!assetUrls.has(resource) || resource === indexUrl);
  });
}
async function broadcast(message) {
  for (const client of await windows()) client.postMessage({ ...message, version: config.version, cacheName: config.cacheName });
}
async function cacheComplete() {
  const cache = await caches.open(config.cacheName);
  const found = await Promise.all(config.assets.map(asset => cache.match(new URL(asset.path, self.location.origin).href)));
  return found.every(Boolean);
}
async function download(repair = false) {
  const cache = await caches.open(config.cacheName);
  let completed = 0;
  try {
    await broadcast({ type: 'PWA_DOWNLOADING', completed, total: config.assets.length });
    // Sequential requests bound memory on mobile; a rejected install never activates.
    for (const asset of config.assets) {
      const url = new URL(asset.path, self.location.origin).href;
      const response = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
      if (!response.ok || response.redirected) throw new Error('Static download failed');
      const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
      const hex = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      if (hex !== asset.sha256) throw new Error('Static resource integrity mismatch');
      await cache.put(url, response);
      await broadcast({ type: 'PWA_DOWNLOADING', completed: ++completed, total: config.assets.length });
    }
    await broadcast({ type: 'PWA_DOWNLOADED', total: config.assets.length });
  } catch (error) {
    // A repair keeps all usable resources of the active version. A failed new
    // version deletes only its own incomplete cache, never the working version.
    if (!repair) await caches.delete(config.cacheName);
    await broadcast({ type: 'PWA_DOWNLOAD_FAILED' });
    throw error;
  }
}

self.addEventListener('install', event => { event.waitUntil(download()); });
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    if (!await cacheComplete()) throw new Error('Cannot activate incomplete offline resources');
    // Natural activation has no old clients; forced activation first locks every
    // app client below. They reload on controllerchange before continuing work.
    for (const name of await caches.keys()) if (name.startsWith(config.cachePrefix) && name !== config.cacheName) await caches.delete(name);
    await self.clients.claim();
    await broadcast({ type: 'PWA_STATUS', ready: true, total: config.assets.length });
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(config.base)) return;
  const requestedResource = new URL(url.pathname, self.location.origin).href;
  const resource = request.mode === 'navigate' && !assetUrls.has(requestedResource) ? indexUrl : requestedResource;
  if (request.mode !== 'navigate' && !assetUrls.has(resource)) return;
  event.respondWith((async () => {
    const cached = await (await caches.open(config.cacheName)).match(resource);
    if (cached) return cached;
    // Storage eviction can remove cached resources. Never pretend this is ready.
    await broadcast({ type: 'PWA_STATUS', ready: false, total: config.assets.length });
    return fetch(request);
  })());
});

function clientAllowsUpdate(client) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => { channel.port1.close(); resolve(false); }, 5000);
    channel.port1.onmessage = event => { clearTimeout(timeout); channel.port1.close(); resolve(event.data?.safe === true); };
    client.postMessage({ type: 'PWA_CAN_UPDATE', cacheName: config.cacheName }, [channel.port2]);
  });
}
self.addEventListener('message', event => {
  if (event.data?.type === 'PWA_GET_STATUS') event.waitUntil((async () => { event.source?.postMessage({ type: 'PWA_STATUS', ready: await cacheComplete(), total: config.assets.length, version: config.version, cacheName: config.cacheName }); })());
  if (event.data?.type === 'PWA_REPAIR') event.waitUntil(download(true).then(async () => { await broadcast({ type: 'PWA_STATUS', ready: true, total: config.assets.length }); }).catch(() => {}));
  if (event.data?.type === 'PWA_APPLY_UPDATE') event.waitUntil((async () => {
    const clients = await windows();
    if (clients.length === 0 || !(await Promise.all(clients.map(clientAllowsUpdate))).every(Boolean)) { await broadcast({ type: 'PWA_UPDATE_BLOCKED' }); return; }
    if (!await cacheComplete()) { await broadcast({ type: 'PWA_UPDATE_BLOCKED' }); return; }
    await self.skipWaiting();
  })());
});
