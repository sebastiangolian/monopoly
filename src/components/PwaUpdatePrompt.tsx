import { useEffect, useRef, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { applyPwaUpdate } from '../pwa/update'
import type { GameState } from '../game/state'

type Props = {
  game: GameState | null
}

type NoticeProps = {
  error: string
  onApply: () => void
}

export function PwaUpdateNotice({ error, onApply }: NoticeProps) {
  return (
    <aside className="pwa-update" aria-label="Application update">
      <p role="status" aria-live="polite" aria-atomic="true">
        A new version of Monopoly is available. Your game will not be interrupted.
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={onApply}>Reload to update</button>
    </aside>
  )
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
    const result = await applyPwaUpdate(game, async (reloadPage) => {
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
