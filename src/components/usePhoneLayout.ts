import { useSyncExternalStore } from 'react'

/** Phones, unfolded phones and small tablets, upright and on their side; the same conditions as in phone.css. */
export const PHONE_QUERY = '(max-width: 899px) and (orientation: portrait), (orientation: landscape) and (max-width: 1024px) and (max-height: 900px)'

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
