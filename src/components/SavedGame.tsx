import type { CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { GameState } from '../game/state'
import { describeHouseRule, houseRuleTexts } from '../i18n/houseRules'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import TokenFigure from './TokenFigure'

/** What the saved game looks like: the board edition, the round and every player's cash. */
export default function SavedGame({ game, language }: { game: GameState; language: Language }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  return (
    <div className="saved-game">
      <p className="saved-game__edition">
        <strong>{edition.name}</strong>
        {game.roundLimit && <span>{interpolate(ui.roundOf, { round: Math.min(game.round ?? 1, game.roundLimit), limit: game.roundLimit })}</span>}
      </p>
      {game.houseRules && <p className="saved-game__house-rules">{houseRuleTexts[language].title}: {game.houseRules.map((rule) => describeHouseRule(rule, game.editionId, language).title).join(', ')}</p>}
      <ul className="saved-game__players" aria-label={ui.panel.playersCash}>
        {game.players.map((player, index) => (
          <li
            key={player.id}
            className={['saved-game__player', index === game.current && 'is-current', player.bankrupt && 'is-bankrupt'].filter(Boolean).join(' ')}
            style={{ '--player-color': player.color } as CSSProperties}
            aria-current={index === game.current ? 'true' : undefined}
          >
            <span className="setup__player-token" data-player-number={index + 1} aria-hidden="true"><TokenFigure figure={player.piece ?? index} /></span>
            <span className="saved-game__name">{player.name}</span>
            <span className="saved-game__cash">{player.bankrupt ? ui.panel.bankrupt.replace(/[()]/g, '') : formatCurrency(player.cash, edition, language)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
