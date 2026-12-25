import { getHighlights, type Highlight } from '../game/highlights'
import type { GameState } from '../game/state'
import { highlightTexts } from '../i18n/highlights'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'
import { getGameView } from './gameView'

/** What the players will talk about after the game. */
export default function GameHighlights({ game, language }: { game: GameState; language: Language }) {
  const highlights = getHighlights(game)
  if (highlights.length === 0) return null
  const t = highlightTexts[language]
  const { board, money, playerName } = getGameView(game, language)
  const values = (highlight: Highlight): Record<string, string | number> => {
    switch (highlight.kind) {
      case 'leader': return { player: playerName(highlight.playerId), round: highlight.round }
      case 'highestRent': return { space: board[highlight.spaceIndex].name, amount: money(highlight.amount), debtor: playerName(highlight.debtorId), creditor: playerName(highlight.creditorId) }
      case 'bestSpace': return { space: board[highlight.spaceIndex].name, amount: money(highlight.rent) }
      case 'mostVisited': return { space: board[highlight.spaceIndex].name, count: highlight.visits }
      case 'doubles': return { player: playerName(highlight.playerId), count: highlight.count }
    }
  }
  return (
    <section aria-labelledby="game-highlights-heading">
      <h3 id="game-highlights-heading">{t.title}</h3>
      <dl className="panel__highlights">
        {highlights.map((highlight) => (
          <div key={highlight.kind} data-highlight={highlight.kind}>
            <dt>{t[highlight.kind].label}</dt>
            <dd>{interpolate(t[highlight.kind].text, values(highlight))}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
