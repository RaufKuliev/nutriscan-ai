self.addEventListener('push', (event) => {
  let data = { title: 'NutriScan AI', body: 'Не забудьте залогировать приём пищи!' }
  if (event.data) {
    try {
      data = event.data.json()
    } catch {
      data = { title: 'NutriScan AI', body: event.data.text() }
    }
  }

  event.waitUntil(self.registration.showNotification(data.title, { body: data.body }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/app'))
})
