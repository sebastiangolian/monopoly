import { useEffect, useRef } from 'react'

/** The part of the browser's CloseWatcher that is used here; TypeScript does not know it yet. */
type Watcher = { onclose: (() => void) | null; destroy: () => void }

/**
 * Render it while something is open that the player can leave: Android's back gesture then closes
 * that and not the whole app. Browsers without CloseWatcher (Safari has no back gesture in an
 * installed app) keep their own behaviour.
 */
export default function BackToClose({ onClose }: { onClose: () => void }) {
  const latest = useRef(onClose)
  latest.current = onClose
  useEffect(() => {
    const CloseWatcher = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher
    if (!CloseWatcher) return
    const watcher = new CloseWatcher()
    watcher.onclose = () => latest.current()
    return () => watcher.destroy()
  }, [])
  return null
}
