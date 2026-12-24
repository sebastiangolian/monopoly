import { useEffect, useState, useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/** False while the app is in the background or its tab is not the one on the screen. */
export function useWindowVisible(): boolean {
  return useSyncExternalStore(subscribe, () => document.visibilityState !== 'hidden', () => true)
}

/**
 * True in the one visible window that plays for the computers. Two windows side by side would both
 * roll for them; the browser's lock lets the first one do it, and the next one when that is closed or hidden.
 */
export function useLeadingWindow(): boolean {
  const visible = useWindowVisible()
  const [leads, setLeads] = useState(false)
  useEffect(() => {
    if (!visible) return
    if (!navigator.locks) {
      setLeads(true)
      return () => setLeads(false)
    }
    const request = new AbortController()
    let release: (() => void) | undefined
    navigator.locks.request('monopoly-computers', { signal: request.signal }, () => new Promise<void>((resolve) => {
      release = resolve
      if (request.signal.aborted) resolve()
      else setLeads(true)
    })).catch(() => undefined)
    return () => {
      request.abort()
      release?.()
      setLeads(false)
    }
  }, [visible])
  return leads
}
