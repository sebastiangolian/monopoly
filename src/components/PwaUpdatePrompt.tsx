import { useEffect, useRef, useState } from 'react'
import { registerPwaUpdate } from '../pwa/register'
import { applyPwaUpdate, scheduleSafeReload } from '../pwa/update'
import PwaUpdateNotice from './PwaUpdateNotice'
import type { GameState } from '../game/state'

type Props = {
  game: GameState | null
}

export default function PwaUpdatePrompt({ game }: Props) {
  const updateSW = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null)
  const gameRef = useRef(game)
  const cancelPendingReload = useRef<(() => void) | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [error, setError] = useState('')

  gameRef.current = game

  useEffect(() => {
    updateSW.current = registerPwaUpdate(() => {
      setUpdateAvailable(true)
      cancelPendingReload.current?.()
      cancelPendingReload.current = scheduleSafeReload(
        () => gameRef.current,
        () => window.location.reload(),
        () => setError('The current game could not be saved. The update was not applied.'),
      )
    })

    return () => {
      cancelPendingReload.current?.()
    }
  }, [])

  const applyUpdate = async () => {
    setError('')
    const result = await applyPwaUpdate(gameRef.current, async (reloadPage) => {
      await updateSW.current?.(reloadPage)
    })
    if (result === 'save-failed') {
      setError('The current game could not be saved. The update was not applied.')
    } else if (result === 'update-failed') {
      setError('The update could not be applied. Your saved game is still available.')
    }
  }

  if (!updateAvailable) return null

  return <PwaUpdateNotice error={error} onApply={applyUpdate} />
}
