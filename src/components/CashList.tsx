import { formatCurrency } from '../editions/format'
import { getEdition } from '../editions'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'

/** Every player's cash, with the current player highlighted: in the Game tab, or in the board centre on phones. */
export default function CashList({ game, language }: { game: GameState; language: Language }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  return (
    <ul className="panel__cash-list" aria-label={ui.panel.playersCash}>
      {game.players.map((player, index) => (
        <li
          key={player.id}
          className={[index === game.current && 'is-current', player.bankrupt && 'is-bankrupt'].filter(Boolean).join(' ') || undefined}
          aria-current={index === game.current ? 'true' : undefined}
        >
          <span className="panel__cash-token" style={{ background: player.color }} aria-hidden="true" />
          <span className="panel__cash-name">{player.name}</span>
          <span className="panel__cash-amount">{player.bankrupt ? ui.panel.bankrupt : formatCurrency(player.cash, edition, language)}</span>
        </li>
      ))}
    </ul>
  )
}
