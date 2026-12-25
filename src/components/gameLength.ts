import { minutesLeft } from '../game/playTime'
import type { GameState } from '../game/state'
import { playTimeTexts } from '../i18n/playTime'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'

/** How far a game with an agreed length is; null when it is played until one player is left. */
export function describeGameLength(game: GameState, language: Language): string | null {
  const minutes = minutesLeft(game)
  if (minutes !== null) return interpolate(playTimeTexts[language].left, { count: minutes })
  if (!game.roundLimit) return null
  if (game.timeLimit || game.finishedEarly) return playTimeTexts[language].lastRound
  return interpolate(getUi(language).roundOf, { round: Math.min(game.round ?? 1, game.roundLimit), limit: game.roundLimit })
}
