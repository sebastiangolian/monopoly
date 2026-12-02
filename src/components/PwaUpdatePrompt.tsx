import { useEffect, useRef, useState } from 'react'
import { registerPwaUpdate } from '../pwa/register'
import { scheduleSafeReload } from '../pwa/update'
import PwaUpdateNotice from './PwaUpdateNotice'
import type { GameState } from '../game/state'

type Props = {
  game: GameState | null
}

export default function PwaUpdatePrompt({ game }: Props) {
  const gameRef = useRef(game)
  const cancelPendingReload = useRef<(() => void) | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [error, setError] = useState('')

  gameRef.current = game

  const requestSafeReload = () => {
    cancelPendingReload.current?.()
    cancelPendingReload.current = scheduleSafeReload(
      () => gameRef.current,
      () => window.location.reload(),
      () => setError('The current game could not be saved. The update was not applied.'),
    )
  }

  useEffect(() => {
    registerPwaUpdate(() => {
      setUpdateAvailable(true)
      requestSafeReload()
    })

    return () => {
      cancelPendingReload.current?.()
    }
  }, [])

  if (!updateAvailable) return null

  return <PwaUpdateNotice error={error} onApply={requestSafeReload} />
}
