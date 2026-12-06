import { formatCurrency } from '../editions/format'
import { getEdition } from '../editions'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'
import Dice from './Dice'
import { GAME_TITLE } from '../brand'

type BoardCenterActionsProps = {
  game: GameState
  language: Language
  spaceName: string
  canBuy: boolean
  canPayBail: boolean
  canPayDebt: boolean
  canUseJailCard: boolean
  onRoll: () => void
  onEndTurn: () => void
  onBuy: () => void
  onPass: () => void
  onPayBail: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  onPayDebt: () => void
}

export default function BoardCenterActions({
  game,
  language,
  spaceName,
    canPayBail,
  canPayDebt,
  canUseJailCard,
  onRoll,
  onEndTurn,
  onPayBail,
  onUseJailCard,
  onRollForDoubles,
  onPayDebt,
}: BoardCenterActionsProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const edition = getEdition(game.editionId)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const auction = game.phase === 'auction' ? game.auction : null
  const auctionBidder = auction?.currentBidderId == null
    ? undefined
    : game.players.find((candidate) => candidate.id === auction.currentBidderId)
  const debtPlayer = game.phase === 'debt' && game.debt
    ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
    : undefined
  const player = game.phase === 'debt' ? debtPlayer : game.phase === 'auction' ? auctionBidder : game.players[game.current]
  const computerTurn = player?.controller === 'computer'
  const auctionProperty = auction ? edition.spaces[auction.propertyIndex]?.space : undefined
  const lastRollId = [...(game.events ?? [])].reverse().find((event) => event.type === 'diceRolled')?.id ?? 0

  return (
    <div className="board-center-actions" role="group" aria-label={ui.panel.availableActions}>
      <p className="board-center-actions__brand">
        <span className="board-center-actions__logo">{GAME_TITLE}</span>
        <span className="board-center-actions__edition">{edition.name}</span>
      </p>
      <p className="board-center-actions__player">
        {player && <span className="board-center-actions__token" style={{ background: player.color }} aria-hidden="true" />}
        <strong>{player?.name}</strong>
        {player && <span className="board-center-actions__cash">{money(player.cash)}</span>}
      </p>
      <p className="board-center-actions__location">
        {game.phase === 'auction' && auctionProperty ? auctionProperty.name : spaceName}
      </p>
      <Dice
        className="board-center-actions__dice"
        dice={game.dice}
        rollId={lastRollId}
        label={game.dice
          ? interpolate(dictionary.accessibility.dice, {
            first: game.dice[0],
            second: game.dice[1],
            total: game.dice[0] + game.dice[1],
            suffix: game.dice[0] === game.dice[1] ? ui.panel.doublesSuffix : '',
          })
          : ui.panel.diceNotRolled}
      />
      {computerTurn ? (
        <p className="board-center-actions__waiting" role="status">{ui.computerPlayer}</p>
      ) : (
        <div className="board-center-actions__buttons">
          {game.phase === 'roll' && (
            <button type="button" onClick={onRoll}>
              {game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}
            </button>
          )}
          {game.phase === 'decision' && (
            <p className="board-center-actions__waiting" role="status">{ui.panel.buyProperty}</p>
          )}
          {game.phase === 'jail' && (
            <>
              {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
              {canPayBail && <button type="button" onClick={onPayBail}>{ui.panel.payBail}</button>}
              <button type="button" className="board-center-actions__secondary" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
            </>
          )}
          {game.phase === 'auction' && (
            // The auction dialog holds the bid controls; the centre behind it only names the phase.
            <p className="board-center-actions__waiting" role="status">{ui.panel.propertyAuction}</p>
          )}
          {game.phase === 'debt' && game.debt && (
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt}>
              {interpolate(ui.panel.settleDebt, { amount: money(game.debt.amount) })}
            </button>
          )}
          {game.phase === 'endTurn' && (
            <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>
          )}
          {game.phase === 'trade' && (
            <p className="board-center-actions__waiting" role="status">{ui.panel.tradePassDevice}</p>
          )}
          {game.phase === 'gameOver' && (
            <p className="board-center-actions__waiting" role="status">{dictionary.game.gameOver}</p>
          )}
        </div>
      )}
    </div>
  )
}
