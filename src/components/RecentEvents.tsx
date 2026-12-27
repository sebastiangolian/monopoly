import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import { getUi } from '../i18n/ui'
import type { Language } from '../i18n/types'
import { buildingRun } from './buildingRun'
import { describeGameEvent } from './GameLog'
import { Piece } from './TokenFigure'

/** More than the tallest screen has room for; CSS leaves out the oldest that do not fit. */
const MAX_EVENTS = 12

/** What changed money or property; rolls, moves and bids are only in the log. */
function tellsMuch(event: GameEvent): boolean {
  switch (event.type) {
    case 'propertiesDealt':
    case 'propertyPurchased':
    case 'rentPaid':
    case 'rentWaived':
    case 'cashCollected':
    case 'payment':
    case 'taxPaid':
    case 'cardDrawn':
    case 'jail':
    case 'bankruptcy':
    case 'propertyFinancing':
    case 'buildingChanged': return true
    case 'auction': return event.action === 'won'
    // The payment before it says how much was missing.
    case 'debt': return event.action === 'settled'
    // A proposed trade stays private until its recipient opens it.
    case 'trade': return event.action === 'accepted'
    default: return false
  }
}

/** The latest news under the players' cards, where a wide screen has room beside the board. */
export default function RecentEvents({ game, language }: { game: GameState; language: Language }) {
  const ui = getUi(language)
  const news = (game.events ?? []).filter(tellsMuch).slice(-2 * MAX_EVENTS)
  // Houses built with one tap are one line with one price, as in the log.
  const partOfLater = new Set<GameEvent>(news.flatMap((event) => buildingRun(game.events ?? [], event).slice(0, -1)))
  const events = news.filter((event) => !partOfLater.has(event)).slice(-MAX_EVENTS).reverse()
  if (events.length === 0) return null
  return (
    <section className="recent-events" aria-labelledby="recent-events-heading">
      <h2 id="recent-events-heading">{ui.panel.recentEvents}</h2>
      <ol>
        {events.map((event) => {
          const seat = game.players.findIndex(({ id }) => id === event.actorId)
          return (
            <li key={event.id}>
              {seat >= 0 ? <Piece className="recent-events__token" seat={seat} color={game.players[seat].color} aria-hidden="true" /> : <span />}
              <span>{describeGameEvent(event, game, language, game.events).replaceAll(` 🤖 (${ui.computerPlayer})`, '')}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
