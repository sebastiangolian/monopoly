import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { getHighlights, type Highlight } from '../game/highlights'
import type { GameState } from '../game/state'
import { highlightTexts } from '../i18n/highlights'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'

/** What the players will talk about after the game. */
export default function GameHighlights({ game, language }: { game: GameState; language: Language }) {
  const highlights = getHighlights(game)
  if (highlights.length === 0) return null
  return (
    <section aria-labelledby="game-highlights-heading">
      <h3 id="game-highlights-heading">{highlightTexts[language].title}</h3>
      <HighlightList highlights={highlights} names={game.players.map(({ name }) => name)} editionId={game.editionId} language={language} />
    </section>
  )
}

/** `names` in seat order, which is the order of the player ids. */
export function HighlightList({ highlights, names, editionId, language }: { highlights: readonly Highlight[]; names: readonly string[]; editionId: string; language: Language }) {
  const t = highlightTexts[language]
  const edition = getEdition(editionId)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const space = (index: number) => edition.spaces[index].space.name
  const values = (highlight: Highlight): Record<string, string | number> => {
    switch (highlight.kind) {
      case 'leader': return { player: names[highlight.playerId], round: highlight.round }
      case 'highestRent': return { space: space(highlight.spaceIndex), amount: money(highlight.amount), debtor: names[highlight.debtorId], creditor: names[highlight.creditorId] }
      case 'bestSpace': return { space: space(highlight.spaceIndex), amount: money(highlight.rent) }
      case 'mostVisited': return { space: space(highlight.spaceIndex), count: highlight.visits }
      case 'doubles': return { player: names[highlight.playerId], count: highlight.count }
    }
  }
  return (
    <dl className="panel__highlights">
      {highlights.map((highlight) => (
        <div key={highlight.kind} data-highlight={highlight.kind}>
          <dt>{t[highlight.kind].label}</dt>
          <dd>{interpolate(t[highlight.kind].text, values(highlight))}</dd>
        </div>
      ))}
    </dl>
  )
}
