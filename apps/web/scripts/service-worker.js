// The build puts `version` and `files` in front of this. A new version waits until every tab is
// closed, so a page never gets files from two builds.
addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(files)))
})

addEventListener('activate', (event) => {
  async function dropOld() {
    const old = (await caches.keys()).filter((name) => name !== version)
    await Promise.all(old.map((name) => caches.delete(name)))
  }
  event.waitUntil(dropOld())
})

addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url)
  if (origin !== location.origin || !files.includes(pathname)) return
  event.respondWith(
    caches.match(pathname, { cacheName: version }).then((kept) => kept ?? fetch(event.request)),
  )
})
