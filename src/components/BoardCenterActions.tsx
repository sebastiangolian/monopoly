import { useEffect, useState } from 'react'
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
  onAuctionBid: (playerId: number, amount: number) => void
  onAuctionDropOut: (playerId: number) => void
}

export default function BoardCenterActions({
  game,
  language,
  spaceName,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  onRoll,
  onEndTurn,
  onBuy,
  onPass,
  onPayBail,
  onUseJailCard,
  onRollForDoubles,
  onPayDebt,
  onAuctionBid,
  onAuctionDropOut,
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
  const [auctionBid, setAuctionBid] = useState(String((auction?.currentBid ?? 0) + 1))

  useEffect(() => {
    setAuctionBid(String((auction?.currentBid ?? 0) + 1))
  }, [auction?.propertyIndex, auction?.currentBid, auction?.currentBidderId])

  const auctionAmount = Number(auctionBid)
  const validAuctionBid = Boolean(
    auctionBidder && Number.isSafeInteger(auctionAmount) &&
    auctionAmount > (auction?.currentBid ?? 0) && auctionAmount <= auctionBidder.cash,
  )
  const auctionProperty = auction ? edition.spaces[auction.propertyIndex]?.space : undefined

  return (
    <div className="board-center-actions" role="group" aria-label={ui.panel.availableActions}>
      <p className="board-center-actions__player">
        <strong>{player?.name}</strong>
        {player && <span>{money(player.cash)}</span>}
      </p>
      <p className="board-center-actions__location">
        {game.phase === 'auction' && auctionProperty ? auctionProperty.name : spaceName}
      </p>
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
          {game.phase === 'decision' && (
            <>
              <button type="button" onClick={onBuy} disabled={!canBuy}>{ui.panel.buyProperty}</button>
              <button type="button" className="board-center-actions__secondary" onClick={onPass}>{ui.panel.pass}</button>
            </>
          )}
          {game.phase === 'jail' && (
            <>
              {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
              {canPayBail && <button type="button" onClick={onPayBail}>{ui.panel.payBail}</button>}
              <button type="button" className="board-center-actions__secondary" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
            </>
          )}
          {game.phase === 'auction' && auction && auctionBidder && (
            <>
              <label className="board-center-actions__bid-label" htmlFor="board-center-auction-bid">
                {interpolate(ui.panel.auctionOfferLabel, {
                  minimum: money(auction.currentBid + 1),
                  maximum: money(auctionBidder.cash),
                })}
              </label>
              <input
                id="board-center-auction-bid"
                type="number"
                inputMode="numeric"
                min={auction.currentBid + 1}
                max={auctionBidder.cash}
                step="1"
                value={auctionBid}
                onChange={(event) => setAuctionBid(event.target.value)}
              />
              <button type="button" disabled={!validAuctionBid} onClick={() => onAuctionBid(auctionBidder.id, auctionAmount)}>
                {ui.panel.raiseOffer}
              </button>
              <button type="button" className="board-center-actions__secondary" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                {ui.panel.dropOut}
              </button>
            </>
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
