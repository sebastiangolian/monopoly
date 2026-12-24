import type { CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import TokenFigure from './TokenFigure'

/** Phones: a card for every player at the top of the screen, with the current player lit up. */
export default function PlayerHud({ game, language }: { game: GameState; language: Language }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  return (
    <ul className="player-hud" aria-label={ui.panel.playersCash}>
      {game.players.map((player, index) => (
        <li
          key={player.id}
          className={['player-hud__card', index === game.current && 'is-current', player.bankrupt && 'is-bankrupt'].filter(Boolean).join(' ')}
          style={{ '--player-color': player.color } as CSSProperties}
          aria-current={index === game.current ? 'true' : undefined}
        >
          <span className="player-hud__name">
            <span className="player-hud__token" data-player-number={index + 1} aria-hidden="true"><TokenFigure index={index} /></span>
            <span className="player-hud__name-text">{player.name}</span>
            {player.inJail && <span className="player-hud__jail" role="img" aria-label={ui.inJail}>🔒</span>}
          </span>
          <span className="player-hud__cash">{player.bankrupt ? ui.panel.bankrupt.replace(/[()]/g, '') : formatCurrency(player.cash, edition, language)}</span>
        </li>
      ))}
    </ul>
  )
}
