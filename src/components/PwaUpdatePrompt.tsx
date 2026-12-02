import { useEffect, useRef, useState } from 'react'
import { registerPwaUpdate } from '../pwa/register'
import { applyPwaUpdate } from '../pwa/update'
import PwaUpdateNotice from './PwaUpdateNotice'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'

type Props = {
  game: GameState | null
  language?: Language
}

export default function PwaUpdatePrompt({ game, language = 'en' }: Props) {
  const t = getUi(language).panel
  const updateSW = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [error, setError] = useState<'save-failed' | 'update-failed' | ''>('')

  useEffect(() => {
    updateSW.current = registerPwaUpdate(() => setUpdateAvailable(true))
  }, [])

  const applyUpdate = async () => {
    setError('')
    const result = await applyPwaUpdate(game, async (reloadPage) => {
      await updateSW.current?.(reloadPage)
    })
    if (result === 'save-failed') {
      setError('save-failed')
    } else if (result === 'update-failed') {
      setError('update-failed')
    }
  }

  if (!updateAvailable) return null

  return <PwaUpdateNotice language={language} error={error === 'save-failed' ? t.updateSaveFailed : error === 'update-failed' ? t.updateFailed : ''} onApply={applyUpdate} />
}
