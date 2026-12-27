self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Share', {
    body: 'Новое сообщение', icon: '/share-icon-192.png', badge: '/share-icon-192.png', tag: 'share-message'
  }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    for (const client of clients) if (new URL(client.url).origin === self.location.origin) return client.focus()
    return self.clients.openWindow('/')
  }))
})
