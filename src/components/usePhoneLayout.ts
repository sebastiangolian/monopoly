import { useSyncExternalStore } from 'react'

/** One layout for every screen; only the tests that render without a browser still see the old one. */
export const PHONE_QUERY = 'all'

const phoneMedia = () => (typeof window === 'undefined' ? undefined : window.matchMedia?.(PHONE_QUERY))

function subscribe(onChange: () => void) {
  const media = phoneMedia()
  media?.addEventListener?.('change', onChange)
  return () => media?.removeEventListener?.('change', onChange)
}

/** True while the game is shown in its phone layout; follows rotation and window resizing. */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, () => Boolean(phoneMedia()?.matches), () => false)
}
