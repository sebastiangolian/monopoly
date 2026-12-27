import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import { getCashChanges } from './moneyMove'
import { widthOf } from './phoneSpaceLabel'
import TokenFigure from './TokenFigure'

/** How long a gain or loss stays on a player's card. */
const CHANGE_DURATION_MS = 2600

/** Phones: a card for every player at the top of the screen, with the current player lit up. */
export default function PlayerHud({ game, language }: { game: GameState; language: Language }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  const { players } = game
  const lastCash = useRef<ReadonlyMap<number, number>>(new Map(players.map(({ id, cash }) => [id, cash])))
  const [changes, setChanges] = useState<{ key: number; byPlayer: ReadonlyMap<number, number> }>({ key: 0, byPlayer: new Map() })
  useEffect(() => {
    const byPlayer = getCashChanges(lastCash.current, players)
    if (byPlayer.size === 0) return
    lastCash.current = new Map(players.map(({ id, cash }) => [id, cash]))
    setChanges((current) => ({ key: current.key + 1, byPlayer }))
  }, [players])
  useEffect(() => {
    if (changes.byPlayer.size === 0) return
    const timeout = window.setTimeout(() => setChanges((current) => ({ ...current, byPlayer: new Map() })), CHANGE_DURATION_MS)
    return () => window.clearTimeout(timeout)
  }, [changes])
  const amounts = players.map((player) => (player.bankrupt ? ui.panel.bankrupt.replace(/[()]/g, '') : formatCurrency(player.cash, edition, language)))
  // CSS sizes the digits by their number, so that a rich player's cash is never cut.
  const lengths = {
    '--cash-total': amounts.reduce((sum, amount) => sum + amount.length, 0),
    // The word for a bankrupt player is long in some languages; it shrinks alone.
    '--cash-longest': Math.max(...amounts.filter((_, index) => !players[index].bankrupt).map((amount) => amount.length)),
  } as CSSProperties
  return (
    <ul className="player-hud" style={lengths} aria-label={ui.panel.playersCash}>
      {players.map((player, index) => {
        const change = changes.byPlayer.get(player.id)
        return (
        <li
          key={player.id}
          className={['player-hud__card', index === game.current && 'is-current', player.bankrupt && 'is-bankrupt'].filter(Boolean).join(' ')}
          style={{ '--player-color': player.color } as CSSProperties}
          aria-current={index === game.current ? 'true' : undefined}
        >
          {/* CSS sizes the letters by the width of the name, so that it stays whole. */}
          <span className="player-hud__name" style={{ '--name-width': widthOf(player.name).toFixed(2) } as CSSProperties}>
            <span className="player-hud__name-text">{player.name}</span>
          </span>
          {/* In Jail the piece is behind bars, as on the board. */}
          <span className={player.inJail ? 'player-hud__token is-jailed' : 'player-hud__token'} data-player-number={index + 1} {...(player.inJail ? { role: 'img', 'aria-label': ui.inJail } : { 'aria-hidden': true })}><TokenFigure index={index} /></span>
          <span className="player-hud__cash" style={player.bankrupt ? { '--cash-longest': amounts[index].length } as CSSProperties : undefined}>{amounts[index]}</span>
          {/* The notification says the same in words. */}
          {change !== undefined && (
            <span key={changes.key} className={`player-hud__change player-hud__change--${change > 0 ? 'gain' : 'loss'}`} aria-hidden="true">
              {change > 0 ? '+' : '−'}{formatCurrency(Math.abs(change), edition, language)}
            </span>
          )}
        </li>
        )
      })}
    </ul>
  )
}
