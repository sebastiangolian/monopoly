import { Workbox } from 'workbox-window'

export const PWA_UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000

export function registerPwaUpdate(onNeedRefresh: () => void) {
  if (!('serviceWorker' in navigator)) return async () => {}

  const workbox = new Workbox(`${import.meta.env.BASE_URL}sw.js`, {
    scope: import.meta.env.BASE_URL,
    type: 'classic',
    updateViaCache: 'none',
  })
  let registration: ServiceWorkerRegistration | undefined

  workbox.addEventListener('activated', (event) => {
    if (event.isUpdate || event.isExternal) onNeedRefresh()
  })

  const checkForUpdates = async () => {
    if (!registration || registration.installing || !navigator.onLine) return

    try {
      await registration.update()
    } catch {
      // A failed network check should not interrupt the running application.
    }
  }

  void workbox.register({ immediate: true }).then((registered) => {
    registration = registered
    void checkForUpdates()
  }).catch(() => {
    // Service worker registration can fail in unsupported or restricted environments.
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForUpdates()
  })
  window.setInterval(() => void checkForUpdates(), PWA_UPDATE_CHECK_INTERVAL_MS)

  return async () => {
    await checkForUpdates()
  }
}
