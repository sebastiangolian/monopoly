import { useEffect, useRef, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { applyPwaUpdate } from '../pwa/update'
import PwaUpdateNotice from './PwaUpdateNotice'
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
