// Sow2Track web pop-ups (push notifications), the same as the phone's.
// The server sends data only (title, text, the 🔔 list's icon, which
// notification); this shows it — even with no Sow2Track tab open — and a
// click opens that notification the way the 🔔 list does.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    const payload = event.data ? event.data.json() : {}
    data = payload.data || payload
  } catch {
    data = {}
  }
  const title = data.title || 'Sow2Track'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: data.icon || '/apple-touch-icon.png',
      // One pop-up per notification (never twice).
      tag: data.notificationId || undefined,
      data: { notificationId: data.notificationId || null },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const id = event.notification.data && event.notification.data.notificationId
  const url = id ? `/?openNotification=${encodeURIComponent(id)}` : '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      // Sow2Track already open: show it there.
      for (const w of windows) {
        if ('focus' in w) {
          if (id) w.postMessage({ type: 'openNotification', id })
          return w.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
