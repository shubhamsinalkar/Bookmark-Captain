/* Service worker: shows push notifications (`PushMessage` in @bc/shared). It caches nothing. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  const { title, body, tag, url, actionUrl } = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(title ?? 'Bookmark Captain', {
      body,
      tag,
      // Without this, a notification that replaces an unread one arrives silently.
      renotify: Boolean(tag),
      icon: '/icon-192.png',
      data: { url, actionUrl },
      actions: actionUrl
        ? [
            { action: 'open', title: 'Open' },
            { action: 'tomorrow', title: 'Tomorrow' },
          ]
        : [],
    }),
  );
});

/** Tells the API what the user did. Opening the bookmark must work even if this fails. */
function report(actionUrl, action) {
  return fetch(actionUrl, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action }),
    keepalive: true,
  }).catch(() => undefined);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url, actionUrl } = event.notification.data ?? {};
  const action = event.action === 'tomorrow' ? 'tomorrow' : 'open';
  const work = actionUrl ? [report(actionUrl, action)] : [];
  if (action === 'open') {
    const target = new URL(url ?? '/inbox', self.location.origin);
    if (/^https?:$/.test(target.protocol)) work.push(self.clients.openWindow(target.href));
  }
  event.waitUntil(Promise.all(work));
});
