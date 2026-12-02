import { registerSW } from 'virtual:pwa-register'

export function registerPwaUpdate(onNeedRefresh: () => void) {
  return registerSW({ immediate: true, onNeedRefresh })
}
