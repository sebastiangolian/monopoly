import type { GameState } from '../game/state'
import { shareResultTexts } from '../i18n/shareResult'
import type { Language } from '../i18n/types'
import { shareText } from './shareText'
import { useShare } from './useShare'

/** Hands the result to another app. */
export default function ShareResult({ game, language, phone }: { game: GameState; language: Language; phone: boolean }) {
  const [outcome, share] = useShare(phone)
  const t = shareResultTexts[language]
  return (
    <div className="share-result">
      <button type="button" className="share-result__button" onClick={() => { void share(shareText(game, language), window.location.origin + import.meta.env.BASE_URL) }}>{t.share}</button>
      <p role="status">{outcome && t[outcome]}</p>
    </div>
  )
}
