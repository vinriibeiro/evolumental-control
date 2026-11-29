// Service worker do VLM Control.
// - Páginas: rede primeiro (sempre a versão mais nova), cópia em cache como reserva offline.
// - /assets/*: arquivos com hash no nome, imutáveis → cache primeiro.
// - Nada de outros domínios (Supabase, APIs) é interceptado.
const VERSION = 'vlm-v8'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** A autorização fica na aba que abriu o vídeo e é pedida de novo a cada requisição. */
async function driveVideoSource(clientId, key) {
  const client = clientId && await self.clients.get(clientId)
  if (!client) return null
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    const finish = (value) => {
      clearTimeout(timeout)
      port1.close()
      resolve(value)
    }
    const timeout = setTimeout(() => finish(null), 3000)
    port1.onmessage = (event) => finish(event.data)
    client.postMessage({ type: 'drive-video-source', key }, [port2])
  })
}

async function streamDriveVideo(event, key) {
  const req = event.request
  if (req.destination !== 'video') return new Response(null, { status: 404 })
  const source = await driveVideoSource(event.clientId, key)
  if (!source?.token || !/^[A-Za-z0-9_-]{10,128}$/.test(source.id)) return new Response(null, { status: 401 })
  const headers = new Headers({ Authorization: `Bearer ${source.token}` })
  if (source.resourceKey && /^[A-Za-z0-9_-]{1,128}$/.test(source.resourceKey)) {
    headers.set('X-Goog-Drive-Resource-Keys', `${source.id}/${source.resourceKey}`)
  }
  const range = req.headers.get('Range')
  const file = `https://www.googleapis.com/drive/v3/files/${source.id}`
  const options = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: req.signal }
  const mediaHeaders = new Headers(headers)
  if (range) mediaHeaders.set('Range', range)
  const media = await fetch(`${file}?alt=media&supportsAllDrives=true`, { ...options, headers: mediaHeaders })
  if (!media.ok) {
    await media.body?.cancel()
    return new Response(null, { status: media.status })
  }
  const mime = media.headers.get('Content-Type') || 'application/octet-stream'
  if (!/^(video\/|application\/octet-stream(?:$|;))/i.test(mime)) {
    await media.body?.cancel()
    return new Response(null, { status: 415 })
  }
  const responseHeaders = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff' })
  const length = media.headers.get('Content-Length')
  if (length) responseHeaders.set('Content-Length', length)
  if (media.status === 206) {
    let contentRange = media.headers.get('Content-Range')
    if (!contentRange) {
      // O navegador pode ocultar Content-Range na resposta CORS do Google.
      const metadata = await fetch(`${file}?fields=size&supportsAllDrives=true`, { ...options, headers })
      const size = metadata.ok ? Number((await metadata.json()).size) : 0
      const bounds = /^bytes=(\d*)-(\d*)$/.exec(range ?? '')
      if (bounds && Number.isSafeInteger(size) && size > 0 && (bounds[1] || bounds[2])) {
        const start = bounds[1] ? Number(bounds[1]) : Math.max(0, size - Number(bounds[2]))
        const end = bounds[1] && bounds[2] ? Math.min(size - 1, Number(bounds[2])) : size - 1
        if (start <= end && (!length || Number(length) === end - start + 1)) contentRange = `bytes ${start}-${end}/${size}`
      }
    }
    if (!contentRange) {
      await media.body?.cancel()
      return new Response(null, { status: 502 })
    }
    responseHeaders.set('Content-Range', contentRange)
    responseHeaders.set('Accept-Ranges', 'bytes')
  }
  return new Response(media.body, { status: media.status, headers: responseHeaders })
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return

  const video = /^\/drive-video\/([a-f0-9-]{36})$/.exec(url.pathname)
  if (video) {
    event.respondWith(streamDriveVideo(event, video[1]).catch(() => new Response(null, { status: 502 })))
    return
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(VERSION).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  if (['/assets/', '/icons/', '/questoes/', '/pdfjs/'].some((path) => url.pathname.startsWith(path))) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(VERSION).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
  }
})
