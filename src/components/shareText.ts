import { GAME_TITLE } from '../brand'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { calculateFinalStandings } from '../game/rules'
import type { GameState } from '../game/state'
import { getDictionary } from '../i18n'
import { finishedGamesTexts } from '../i18n/finishedGames'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'

/** The result of a finished game as a short message: the winner, everyone's net worth and the length of the game. */
export function shareText(game: GameState, language: Language): string {
  const dictionary = getDictionary(language)
  const edition = getEdition(game.editionId)
  const standings = calculateFinalStandings(game)
  return [
    `🏆 ${GAME_TITLE}: ${interpolate(dictionary.game.winner, { player: standings[0].playerName })}`,
    ...standings.map(({ playerName, netWorth, bankrupt }, place) => `${place + 1}. ${playerName}: ${bankrupt ? dictionary.game.bankrupt : formatCurrency(netWorth, edition, language)}`),
    interpolate(finishedGamesTexts[language].round, { count: game.round ?? 1 }),
  ].join('\n')
}
