import { useEffect, useRef, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { saveGame } from '../game/persistence'
import type { GameState } from '../game/state'

type Props = {
  game: GameState | null
}

export default function PwaUpdatePrompt({ game }: Props) {
  const updateSW = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    updateSW.current = registerSW({
      immediate: true,
      onNeedRefresh() {
        setUpdateAvailable(true)
      },
    })
  }, [])

  const applyUpdate = async () => {
    setError('')
    if (game && !saveGame(game)) {
      setError('The current game could not be saved. The update was not applied.')
      return
    }

    try {
      await updateSW.current?.(true)
    } catch {
      setError('The update could not be applied. Your saved game is still available.')
    }
  }

  if (!updateAvailable) return null

  return (
    <aside className="pwa-update" aria-label="Application update">
      <p role="status" aria-live="polite" aria-atomic="true">
        A new version of Monopoly is available. Your game will not be interrupted.
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={applyUpdate}>Reload to update</button>
    </aside>
  )
}
