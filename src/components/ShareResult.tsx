import { useState } from 'react'
import type { GameState } from '../game/state'
import { shareResultTexts } from '../i18n/shareResult'
import type { Language } from '../i18n/types'
import { shareText } from './shareText'

/** Hands the result to another app: through the share sheet of a phone, elsewhere through the clipboard. */
export default function ShareResult({ game, language, phone }: { game: GameState; language: Language; phone: boolean }) {
  const [outcome, setOutcome] = useState<'copied' | 'failed' | null>(null)
  const t = shareResultTexts[language]
  const share = async () => {
    setOutcome(null)
    const text = shareText(game, language)
    const url = window.location.origin + import.meta.env.BASE_URL
    if (phone && navigator.share) {
      try {
        await navigator.share({ text, url })
        return
      } catch (error) {
        // Closing the share sheet is a decision, not a failure; a second tap finds the sheet already open.
        if (error instanceof DOMException && (error.name === 'AbortError' || error.name === 'InvalidStateError')) return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      setOutcome('copied')
    } catch {
      setOutcome('failed')
    }
  }
  return (
    <div className="share-result">
      <button type="button" className="share-result__button" onClick={() => { void share() }}>{t.share}</button>
      <p role="status">{outcome && t[outcome]}</p>
    </div>
  )
}
