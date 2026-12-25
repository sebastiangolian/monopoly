import { getEdition } from '../editions'
import type { GameState } from '../game/state'

/**
 * What the last drawn card costs or brings in all, for the cards that leave the sum to the player:
 * so much for every house and hotel, or from or to every other player. Null for all the others.
 */
export function getCardTotal(game: GameState): number | null {
  const events = game.events ?? []
  const at = events.findLastIndex((event) => event.type === 'cardDrawn')
  const drawn = events[at]
  if (drawn?.type !== 'cardDrawn') return null
  const effect = getEdition(game.editionId).decks[drawn.deck][drawn.cardId]?.effect
  switch (effect?.type) {
    // The log knows the sum: the houses may have been sold since to pay it.
    case 'repair': {
      const paid = events.slice(at).find((event) => event.type === 'payment' && event.reason === 'repair')
      return paid?.type === 'payment' ? paid.amount : 0
    }
    case 'payEach':
    case 'collectFromEach': return effect.amount * game.players.filter((player) => !player.bankrupt && player.id !== drawn.actorId).length
    default: return null
  }
}
