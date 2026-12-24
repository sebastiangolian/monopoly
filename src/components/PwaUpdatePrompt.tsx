import { useEffect, useRef, useState } from 'react'
import { registerPwaUpdate } from '../pwa/register'
import { scheduleSafeReload } from '../pwa/update'
import PwaUpdateNotice from './PwaUpdateNotice'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'

const UPDATED_SESSION_KEY = 'monopoly:pwa-updated'
/** "Updated to version…" is only good to know, so it leaves the screen to the game again. */
const UPDATED_NOTICE_MS = 8000

type Props = {
  game: GameState | null
  language: Language
}

export default function PwaUpdatePrompt({ game, language }: Props) {
  const gameRef = useRef(game)
  const languageRef = useRef(language)
  const cancelPendingReload = useRef<(() => void) | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [updatedVersion, setUpdatedVersion] = useState<string | undefined>()
  const [error, setError] = useState('')

  gameRef.current = game
  languageRef.current = language

  const reloadIntoUpdate = () => {
    try {
      window.sessionStorage.setItem(UPDATED_SESSION_KEY, '1')
    } catch {
      // A restricted session storage must not block an otherwise safe update.
    }
    window.location.reload()
  }

  const requestSafeReload = () => {
    cancelPendingReload.current?.()
    cancelPendingReload.current = scheduleSafeReload(
      () => gameRef.current,
      reloadIntoUpdate,
      () => setError(getDictionary(languageRef.current).pwa.saveFailed),
    )
  }

  // The update may be the fix for the failing save, so the player can still take it.
  const applyWithoutSave = () => {
    cancelPendingReload.current?.()
    reloadIntoUpdate()
  }

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(UPDATED_SESSION_KEY) === '1') {
        window.sessionStorage.removeItem(UPDATED_SESSION_KEY)
        setUpdatedVersion(__APP_VERSION__)
      }
    } catch {
      // The update still works when session storage is unavailable.
    }

    registerPwaUpdate(() => {
      setUpdateAvailable(true)
      // The next version matters more than the news about the last one.
      setUpdatedVersion(undefined)
      requestSafeReload()
    })

    return () => {
      cancelPendingReload.current?.()
    }
  }, [])

  useEffect(() => {
    if (!updatedVersion) return
    const timeout = window.setTimeout(() => setUpdatedVersion(undefined), UPDATED_NOTICE_MS)
    return () => window.clearTimeout(timeout)
  }, [updatedVersion])

  if (!updateAvailable && !updatedVersion) return null

  return (
    <PwaUpdateNotice
      error={error}
      language={language}
      updatedVersion={updatedVersion}
      onApply={requestSafeReload}
      onApplyWithoutSave={applyWithoutSave}
    />
  )
}
