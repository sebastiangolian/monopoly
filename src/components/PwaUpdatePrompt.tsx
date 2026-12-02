import { useEffect, useRef, useState } from 'react'
import { registerPwaUpdate } from '../pwa/register'
import { scheduleSafeReload } from '../pwa/update'
import PwaUpdateNotice from './PwaUpdateNotice'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'

const UPDATED_SESSION_KEY = 'monopoly:pwa-updated'

type Props = {
  game: GameState | null
  language: Language
}

export default function PwaUpdatePrompt({ game, language }: Props) {
  const gameRef = useRef(game)
  const cancelPendingReload = useRef<(() => void) | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [updatedVersion, setUpdatedVersion] = useState<string | undefined>()
  const [error, setError] = useState('')

  gameRef.current = game

  const requestSafeReload = () => {
    cancelPendingReload.current?.()
    cancelPendingReload.current = scheduleSafeReload(
      () => gameRef.current,
      () => {
        try {
          window.sessionStorage.setItem(UPDATED_SESSION_KEY, '1')
        } catch {
          // A restricted session storage must not block an otherwise safe update.
        }
        window.location.reload()
      },
      () => setError('The current game could not be saved. The update was not applied.'),
    )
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
      requestSafeReload()
    })

    return () => {
      cancelPendingReload.current?.()
    }
  }, [])

  if (!updateAvailable && !updatedVersion) return null

  return (
    <PwaUpdateNotice
      error={error}
      language={language}
      updatedVersion={updatedVersion}
      onApply={requestSafeReload}
    />
  )
}
