import { useEffect, useRef } from 'react'

/** The part of the browser's CloseWatcher that is used here; TypeScript does not know it yet. */
type Watcher = { onclose: (() => void) | null; destroy: () => void }

/** Layers that lie over the tabs; they watch again when a tab starts to watch after them. */
const upperLayers = new Set<() => void>()

/**
 * Render it while something is open that the player can leave: Android's back gesture then closes
 * that and not the whole app. Browsers without CloseWatcher (Safari has no back gesture in an
 * installed app) keep their own behaviour.
 *
 * The browser closes the newest watcher first. A tab lies `below` everything else, also when it
 * starts to watch last, because the phone was folded or turned while a dialog was open.
 */
export default function BackToClose({ onClose, below = false }: { onClose: () => void; below?: boolean }) {
  const latest = useRef(onClose)
  latest.current = onClose
  useEffect(() => {
    const CloseWatcher = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher
    if (!CloseWatcher) return
    let watcher: Watcher
    const watch = () => {
      watcher = new CloseWatcher()
      watcher.onclose = () => latest.current()
    }
    const watchAgain = () => { watcher.destroy(); watch() }
    watch()
    if (below) upperLayers.forEach((again) => again())
    else upperLayers.add(watchAgain)
    return () => { upperLayers.delete(watchAgain); watcher.destroy() }
  }, [below])
  return null
}
