import { formatCurrency } from '../editions/format'
import { getEdition } from '../editions'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'

type BoardCenterActionsProps = {
  game: GameState
  language: Language
  spaceName: string
  onRoll: () => void
  onPayBail: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  onBuy: () => void
  onPass: () => void
  onEndTurn: () => void
  onNewGame: () => void
  canBuy: boolean
  canPayBail: boolean
  canUseJailCard: boolean
}

export default function BoardCenterActions({
  game,
  language,
  spaceName,
  onRoll,
  onPayBail,
  onUseJailCard,
  onRollForDoubles,
  onBuy,
  onPass,
  onEndTurn,
  onNewGame,
  canBuy,
  canPayBail,
  canUseJailCard,
}: BoardCenterActionsProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const player = game.players[game.current]
  const edition = getEdition(game.editionId)
  const computerTurn = player?.controller === 'computer'
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const currentSpace = edition.spaces[player.position]
  const purchasePrice = currentSpace?.id && edition.pricing.mode === 'custom' &&
    edition.pricing.prices?.[currentSpace.id] !== undefined
    ? edition.pricing.prices[currentSpace.id]
    : currentSpace?.space && 'price' in currentSpace.space ? currentSpace.space.price : 0

  return (
    <div className="board-center-actions" role="group" aria-label={ui.panel.availableActions}>
      <p className="board-center-actions__player">
        <strong>{player?.name}</strong>
        {player && <span>{money(player.cash)}</span>}
      </p>
      <p className="board-center-actions__location">{spaceName}</p>
      {game.dice && (
        <span className="board-center-actions__dice" aria-label={interpolate(dictionary.accessibility.dice, {
          first: game.dice[0],
          second: game.dice[1],
          total: game.dice[0] + game.dice[1],
          suffix: game.dice[0] === game.dice[1] ? ui.panel.doublesSuffix : '',
        })}>
          <span>{game.dice[0]}</span><span>{game.dice[1]}</span>
        </span>
      )}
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
              <button type="button" onClick={onPayBail} disabled={!canPayBail}>
                {ui.panel.payBail} {money(edition.economy.jailBail)}
              </button>
              {canUseJailCard && (
                <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>
              )}
              <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
            </>
          )}
          {game.phase === 'decision' && (
            <>
              <button type="button" onClick={onBuy} disabled={!canBuy}>
                {ui.panel.buyProperty} {spaceName} ({money(purchasePrice)})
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
