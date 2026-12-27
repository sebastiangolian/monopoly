import type { GameState, TradeAssets } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import { completedGroups } from './completedGroups'
import { Piece } from './TokenFigure'

type TradeOutcomeProps = { game: GameState; language: Language; proposerId: number; recipientId: number; offer: Pick<TradeAssets, 'properties'>; request: Pick<TradeAssets, 'properties'> }

/** Who would own a whole colour after the trade: that is when rents double and houses can be built. */
export default function TradeOutcome({ game, language, ...trade }: TradeOutcomeProps) {
  const ui = getUi(language)
  return (
    <ul className="trade-outcome" aria-live="polite">
      {completedGroups(game, trade).map(({ playerId, group }) => {
        const seat = game.players.findIndex(({ id }) => id === playerId)
        const player = game.players[seat]
        return (
          <li key={group} className={`space--group-${group}`}>
            <Piece className="trade-outcome__token" seat={seat} color={player.color} aria-hidden="true" />
            <span>{interpolate(ui.panel.tradeCompletes, { player: player.name, group: ui.colourGroups[group] })}</span>
          </li>
        )
      })}
    </ul>
  )
}
