import { formatCurrency } from '../editions/format'
import { getEdition } from '../editions'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi } from '../i18n/ui'

type BoardCenterActionsProps = {
  game: GameState
  language: Language
  onRoll: () => void
  onPayBail: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  onBuy: () => void
  onPass: () => void
  onEndTurn: () => void
  onNewGame: () => void
}

export default function BoardCenterActions({
  game,
  language,
  onRoll,
  onPayBail,
  onUseJailCard,
  onRollForDoubles,
  onBuy,
  onPass,
  onEndTurn,
  onNewGame,
}: BoardCenterActionsProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const player = game.players[game.current]
  const edition = getEdition(game.editionId)
  const computerTurn = player?.controller === 'computer'
  const money = (amount: number) => formatCurrency(amount, edition, language)

  return (
    <div className="board-center-actions" role="group" aria-label={ui.panel.availableActions}>
      <p className="board-center-actions__player">
        <strong>{player?.name}</strong>
        {player && <span>{money(player.cash)}</span>}
      </p>
      {computerTurn ? (
        <p className="board-center-actions__waiting" role="status">{ui.computerPlayer}</p>
      ) : (
        <div className="board-center-actions__buttons">
          {game.phase === 'roll' && (
            <button type="button" onClick={onRoll}>
              {game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}
            </button>
          )}
          {game.phase === 'jail' && (
            <>
              <button type="button" onClick={onPayBail} disabled={player.cash < edition.economy.jailBail}>
                {ui.panel.payBail} {money(edition.economy.jailBail)}
              </button>
              {player.jailFreeCards.length > 0 && (
                <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>
              )}
              <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
            </>
          )}
          {game.phase === 'decision' && (
            <>
              <button type="button" onClick={onBuy} disabled={player.cash < (edition.spaces[player.position]?.space && 'price' in edition.spaces[player.position].space ? edition.spaces[player.position].space.price : 0)}>
                {ui.panel.buyProperty}
              </button>
              <button type="button" className="board-center-actions__secondary" onClick={onPass}>{ui.panel.pass}</button>
            </>
          )}
          {game.phase === 'endTurn' && (
            <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>
          )}
          {game.phase === 'gameOver' && (
            <button type="button" onClick={onNewGame}>{dictionary.game.newGame}</button>
          )}
        </div>
      )}
    </div>
  )
}
