import { useEffect, useRef, useState } from 'react'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n'
import SettingOption from './SettingOption'

const PREFERENCE_KEY = 'monopoly-wake-lock-enabled'

type WakeLockSentinelLike = {
  released: boolean
  addEventListener: (type: 'release', listener: () => void, options?: { once?: boolean }) => void
  release: () => Promise<void>
}

type WakeLockNavigator = Navigator & {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> }
}

function readPreference(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(PREFERENCE_KEY) === 'true'
  } catch {
    return false
  }
}

export default function PwaWakeLockControl({ language }: { language: Language }) {
  const labels = getDictionary(language).pwa
  const [enabled, setEnabled] = useState(readPreference)
  const [supported, setSupported] = useState(false)
  const sentinel = useRef<WakeLockSentinelLike | null>(null)

  useEffect(() => {
    const wakeLock = (navigator as WakeLockNavigator).wakeLock
    const available = Boolean(window.isSecureContext && wakeLock)
    setSupported(available)
    if (!available || !enabled) return

    let disposed = false
    let requesting = false

    const acquire = async () => {
      if (disposed || requesting || document.visibilityState !== 'visible' || sentinel.current) return
      requesting = true
      try {
        const lock = await wakeLock!.request('screen')
        if (disposed || document.visibilityState !== 'visible') {
          await lock.release()
          return
        }
        sentinel.current = lock
        lock.addEventListener('release', () => {
          if (sentinel.current === lock) sentinel.current = null
          if (!disposed && document.visibilityState === 'visible') void acquire()
        }, { once: true })
      } catch {
        // Wake Lock is best-effort; unsupported or denied requests never block gameplay.
      } finally {
        requesting = false
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void acquire()
      else {
        const lock = sentinel.current
        sentinel.current = null
        if (lock && !lock.released) void lock.release().catch(() => undefined)
      }
    }

    void acquire()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      const lock = sentinel.current
      sentinel.current = null
      if (lock && !lock.released) void lock.release().catch(() => undefined)
    }
  }, [enabled])

  const changePreference = (checked: boolean) => {
    setEnabled(checked)
    try {
      window.localStorage.setItem(PREFERENCE_KEY, String(checked))
    } catch {
      // The preference remains active for this session if storage is unavailable.
    }
  }

  if (supported) return <SettingOption label={labels.keepScreenAwake} hint={labels.wakeLockDescription} language={language} checked={enabled} onChange={changePreference} />
  return (
    <div className="header__preference">
      <label>
        <input type="checkbox" checked={enabled} disabled aria-describedby="wake-lock-hint" readOnly />
        <span>{labels.keepScreenAwake}</span>
      </label>
      <span id="wake-lock-hint" className="header__preference-hint">{labels.wakeLockUnavailable}</span>
    </div>
  )
}
