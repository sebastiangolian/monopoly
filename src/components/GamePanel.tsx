import { useEffect, useRef, useState } from 'react'
import GameLog from './GameLog'
import { SPACES, mortgageInterest, mortgageValue, unmortgageCost } from '../board/spaces'
import { HOUSE_COST_BY_GROUP } from '../game/rents'
import { JAIL_BAIL, MAX_JAIL_ATTEMPTS, MAX_HOUSES, MAX_HOTELS, availableHouseSupply, availableHotelSupply, calculateFinalStandings, jailAttemptsLeft, ownedBy, sellBuilding } from '../game/rules'
import type { Debt, GameState, TradeAssets, DeckName } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'

type GamePanelProps = {
  game: GameState
  language?: Language
  spaceName: string
  isBankAuction?: boolean
  canBuy: boolean
  canPayBail: boolean
  canPayDebt: boolean
  canUseJailCard: boolean
  onRoll: () => void
  onPayBail: () => void
  onPayDebt: () => void
  onDeclareBankruptcy: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  onBuy: () => void
  onPass: () => void
  onAuctionBid: (playerId: number, amount: number) => void
  onAuctionDropOut: (playerId: number) => void
  onEndTurn: () => void
  onMortgage: (index: number) => void
  onUnmortgage: (index: number) => void
  onBuildHouse: (index: number) => void
  onBuildHotel: (index: number) => void
  onSellBuilding: (index: number) => void
  onProposeTrade?: (recipientId: number, offer: TradeAssets, request: TradeAssets) => void
  onAcceptTrade?: () => void
  onRejectTrade?: () => void
  onNewGame: () => void
  onRestart: () => void
}

export default function GamePanel({
  game,
  language = 'en',
  spaceName,
  isBankAuction = false,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  onRoll,
  onPayBail,
  onPayDebt,
  onDeclareBankruptcy,
  onUseJailCard,
  onRollForDoubles,
  onBuy,
  onPass,
  onAuctionBid,
  onAuctionDropOut,
  onEndTurn,
  onMortgage,
  onUnmortgage,
  onBuildHouse,
  onBuildHotel,
  onSellBuilding,
  onProposeTrade,
  onAcceptTrade,
  onRejectTrade,
  onNewGame,
  onRestart,
}: GamePanelProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const latestCardEvent = [...(game.events ?? [])].reverse().find((event) => event.type === 'cardDrawn')
  const [confirmBankruptcy, setConfirmBankruptcy] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const restartTriggerRef = useRef<HTMLButtonElement>(null)
  const restartOpenerRef = useRef<HTMLElement | null>(null)
  const restartDialogRef = useRef<HTMLElement>(null)
  const bankruptcyTriggerRef = useRef<HTMLButtonElement>(null)
  const bankruptcyOpenerRef = useRef<HTMLElement | null>(null)
  const bankruptcyDialogRef = useRef<HTMLDivElement>(null)
  const tradeDialogRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [auctionBid, setAuctionBid] = useState('')
  const [tradeRecipient, setTradeRecipient] = useState('')
  const [tradeOfferCash, setTradeOfferCash] = useState('0')
  const [tradeRequestCash, setTradeRequestCash] = useState('0')
  const [tradeOfferProperties, setTradeOfferProperties] = useState<number[]>([])
  const [tradeRequestProperties, setTradeRequestProperties] = useState<number[]>([])
  const [tradeOfferCards, setTradeOfferCards] = useState<DeckName[]>([])
  const [tradeRequestCards, setTradeRequestCards] = useState<DeckName[]>([])
  const space = SPACES[game.players[game.current].position] ?? SPACES[0]
  const auction = game.phase === 'auction' ? game.auction : null
  const auctionProperty = auction ? SPACES[auction.propertyIndex] : null
  const auctionBidder = auction?.currentBidderId === null || !auction
    ? undefined
    : game.players.find((player) => player.id === auction.currentBidderId)
  const auctionLeader = auction?.highestBidderId === null || !auction
    ? undefined
    : game.players.find((player) => player.id === auction.highestBidderId)
  const nextAuctionParticipant = auction && auction.currentBidderId !== null
    ? (() => {
        const currentIndex = auction.turnOrder.indexOf(auction.currentBidderId)
        for (let offset = 1; offset < auction.turnOrder.length; offset++) {
          const playerId = auction.turnOrder[(currentIndex + offset) % auction.turnOrder.length]
          const participant = auction.participants.find((entry) => entry.playerId === playerId)
          if (participant?.status === 'active') {
            return game.players.find((player) => player.id === playerId)
          }
        }
        return undefined
      })()
    : undefined
  const auctionPropertyMortgaged = auction ? game.mortgaged.includes(auction.propertyIndex) : false
  const auctionMortgageInterest = auctionProperty && auctionPropertyMortgaged &&
    (auctionProperty.type === 'property' || auctionProperty.type === 'railroad' || auctionProperty.type === 'utility')
    ? mortgageInterest(auctionProperty)
    : 0
  useEffect(() => {
    const dialog = confirmRestart ? restartDialogRef.current
      : confirmBankruptcy ? bankruptcyDialogRef.current
        : game.phase === 'trade' && game.trade ? tradeDialogRef.current : null
    if (!dialog) return
    const activeDialog = dialog
    const trigger = confirmRestart ? restartOpenerRef.current
      : confirmBankruptcy ? bankruptcyOpenerRef.current : null
    const dismiss = () => {
      if (confirmRestart) setConfirmRestart(false)
      else if (confirmBankruptcy) setConfirmBankruptcy(false)
      else onRejectTrade?.()
    }
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    const focusable = () => Array.from(activeDialog.querySelectorAll<HTMLElement>(focusableSelector))
    ;(activeDialog.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? focusable()[0] ?? activeDialog).focus()
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (confirmRestart || confirmBankruptcy || onRejectTrade) {
          event.preventDefault()
          dismiss()
        }
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) { event.preventDefault(); activeDialog.focus(); return }
      const first = items[0]
      const last = items[items.length - 1]
      if (document.activeElement === activeDialog) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (trigger?.isConnected) trigger.focus()
      else if (panelRef.current?.isConnected) panelRef.current.focus()
    }
  }, [confirmRestart, confirmBankruptcy, game.phase, game.trade, onRejectTrade])
  useEffect(() => {
    setAuctionBid(String((auction?.currentBid ?? 0) + 1))
  }, [auction?.currentBid, auction?.currentBidderId])
  const price = 'price' in space ? space.price : 0
  const playerName = (id: number | null) => id === null
    ? 'Bank'
    : game.players.find((player) => player.id === id)?.name ?? 'Unknown player'
  const paymentQueue: Debt[] = game.debt
    ? [game.debt, ...game.pendingPayments]
    : []
  const finalStandings = game.phase === 'gameOver' ? calculateFinalStandings(game) : []
  const transferredMortgages = game.bankruptcySummary?.creditorName
    ? game.bankruptcySummary.properties.map((name) => SPACES.findIndex((candidate) => candidate.name === name))
        .filter((index) => index >= 0 && game.mortgaged.includes(index) && game.owners[index] !== undefined)
    : []
  const transferInterest = transferredMortgages.reduce((total, index) => {
    const candidate = SPACES[index]
    return candidate.type === 'property' || candidate.type === 'railroad' || candidate.type === 'utility'
      ? total + mortgageInterest(candidate)
      : total
  }, 0)
  const propertyManager = game.phase === 'debt'
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : game.players[game.current]
  const manageableProperties = propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase)
    ? ownedBy(game.owners, propertyManager.id).filter((index) => {
        const space = SPACES[index]
        return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
      })
    : []

  return (
    <div className="panel" ref={panelRef} tabIndex={-1}>
      <p className="panel__turn" aria-label={interpolate(dictionary.accessibility.currentTurn, { player: game.players[game.current].name })}>
        <span className="token" style={{ background: game.players[game.current].color }} aria-hidden="true" />{' '}
        <strong>{game.players[game.current].name}</strong>{dictionary.common.turn}
        {game.dice && (
          <span className="panel__dice" role="img" aria-label={`Dice rolled: ${game.dice[0]} and ${game.dice[1]}, total ${game.dice[0] + game.dice[1]}${game.dice[0] === game.dice[1] ? ", doubles" : ""}`}>
            <span className="panel__die" aria-hidden="true">{game.dice[0]}</span>
            <span className="panel__die" aria-hidden="true">{game.dice[1]}</span>
            <span className="panel__dice-total">= {game.dice[0] + game.dice[1]}{game.dice[0] === game.dice[1] ? ' (doubles)' : ''}</span>
          </span>
        )}
      </p>
      <p className="panel__message">{game.message}</p>
      <GameLog game={game} language={language} />
      {game.phase !== 'gameOver' && (
        <div className="panel__restart">
          {confirmRestart && (
            <section ref={restartDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="restart-heading" aria-describedby="restart-description" tabIndex={-1}>
              <h2 id="restart-heading">{dictionary.game.restartTitle}</h2>
              <p id="restart-description">{dictionary.game.restartDescription}</p>
              <button type="button" onClick={onRestart}>{dictionary.game.confirmRestart}</button>
              <button type="button" onClick={() => setConfirmRestart(false)} data-dialog-initial-focus>{dictionary.common.cancel}</button>
            </section>
          )}
          <button ref={restartTriggerRef} type="button" hidden={confirmRestart} onClick={() => { restartOpenerRef.current = restartTriggerRef.current; setConfirmRestart(true) }}>{dictionary.game.restart}</button>
        </div>
      )}
      {game.phase === 'gameOver' && (
        <section className="panel__game-over" aria-labelledby="winner-heading">
          <h2 id="winner-heading">{dictionary.game.gameOver}</h2>
          <p className="panel__winner"><strong>{interpolate(dictionary.game.winner, { player: playerName(game.winnerId) })}</strong></p>
          <h3>{dictionary.game.finalStandings}</h3>
          <div className="panel__standings-scroll">
            <table className="panel__standings">
              <caption>{dictionary.accessibility.standings}</caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{dictionary.common.player}</th>
                  <th scope="col">{dictionary.game.status}</th>
                  <th scope="col">{dictionary.common.cash}</th>
                  <th scope="col">{dictionary.game.propertyValue}</th>
                  <th scope="col">{dictionary.game.netWorth}</th>
                </tr>
              </thead>
              <tbody>
                {finalStandings.map((standing, index) => (
                  <tr key={standing.playerId} className={standing.playerId === game.winnerId ? 'is-winner' : undefined}>
                    <td>{index + 1}</td>
                    <th scope="row">{standing.playerName}</th>
                    <td>{standing.bankrupt ? dictionary.game.bankrupt : dictionary.game.winnerStatus}</td>
                    <td>${standing.cash.toLocaleString()}</td>
                    <td>${standing.propertyValue.toLocaleString()}</td>
                    <td><strong>${standing.netWorth.toLocaleString()}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="panel__new-game" onClick={onNewGame}>{dictionary.game.newGame}</button>
        </section>
      )}
      {game.bankruptcySummary && (
        <section className="panel__debt panel__bankruptcy" aria-labelledby="bankruptcy-summary-heading">
          <h2 id="bankruptcy-summary-heading">{interpolate(dictionary.dialogs.bankruptcyTitle, { player: game.bankruptcySummary.debtorName })}</h2>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {game.bankruptcySummary.creditorName ?? 'Bank'}</p>
          {game.bankruptcySummary.creditorName ? (
            <>
              <p><strong>{dictionary.dialogs.cashTransferred}:</strong> ${game.bankruptcySummary.cash}</p>
              <p><strong>{dictionary.dialogs.buildingProceeds}:</strong> ${game.bankruptcySummary.buildingProceeds}</p>
              <p><strong>{dictionary.dialogs.propertiesTransferred} ({game.bankruptcySummary.properties.length}):</strong> {game.bankruptcySummary.properties.length ? game.bankruptcySummary.properties.join(', ') : 'None'}</p>
              {transferredMortgages.length > 0 && (
                <p role="note">The new owner is immediately charged ${transferInterest} in 10% mortgage interest by the bank; any unpaid amount becomes a bank debt. These properties remain mortgaged, and later unmortgaging costs the mortgage value plus 10% interest.</p>
              )}
              <p><strong>{dictionary.dialogs.cardsTransferred} ({game.bankruptcySummary.jailFreeCards.length}):</strong> {game.bankruptcySummary.jailFreeCards.length ? game.bankruptcySummary.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</p>
            </>
          ) : (
            <>
              {game.bankruptcySummary.buildingProceeds > 0 && <p><strong>Buildings liquidated:</strong> ${game.bankruptcySummary.buildingProceeds} returned to the bank.</p>}
              <p>The debtor leaves the game; properties are released and Jail Free cards return to their decks.</p>
            </>
          )}
        </section>
      )}
      {game.lastCard && (
        <div className={`card-draw card-draw--${game.lastCard.deck}`}>
          <strong className="card-draw__deck">
            {game.lastCard.deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}
          </strong>
          <p className="card-draw__text">{latestCardEvent?.type === 'cardDrawn' ? ui.cards[latestCardEvent.deck][latestCardEvent.cardId] : game.lastCard.text}</p>
          <p className="card-draw__outcome">{game.lastCard.outcome}</p>
        </div>
      )}
      {game.phase === 'jail' && (
        <p className="panel__jail">
          🔒 In Jail — bail ${JAIL_BAIL}; {jailAttemptsLeft(game.players[game.current])} of {MAX_JAIL_ATTEMPTS} doubles
          attempts remaining. Failing the last attempt costs ${JAIL_BAIL} and you move by that roll.
        </p>
      )}
      {game.phase === 'auction' && auction && auctionProperty && (
        <section className="panel__auction" aria-labelledby="auction-heading" data-auction-kind={isBankAuction ? 'bankruptcy' : 'declined-property'}>
          <h2 id="auction-heading">{isBankAuction ? ui.panel.bankAuction : ui.panel.propertyAuction}</h2>
          {isBankAuction && (
            <p className="panel__auction-queue">
              {ui.panel.bankAuctionLabel} {game.bankAuctionQueue?.propertyIndices.length === 0 ? ui.panel.finalProperty : ui.panel.moreAuctionProperties}
              {game.bankAuctionQueue && game.bankAuctionQueue.propertyIndices.length > 0 &&
                ` (${game.bankAuctionQueue.propertyIndices.length} remaining)`}
            </p>
          )}
          <p className="panel__auction-property"><strong>{auctionProperty.name}</strong>
            {'price' in auctionProperty && <span> Listed price: ${auctionProperty.price}</span>}
          </p>
          <p className="panel__auction-mortgage">
            {auctionPropertyMortgaged
              ? <>{interpolate(ui.panel.mortgageRetained, { amount: '
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">{interpolate(ui.panel.auctionOfferLabel, { minimum: '
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">{interpolate(ui.panel.passDevice, { player: auctionBidder.name })}</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>{ui.panel.remainingQueue} ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? ui.panel.next : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : ui.panel.notEnoughCash}>
              {interpolate(ui.panel.settleDebt, { amount: '
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? ui.panel.bankruptcyToBank
                        : interpolate(ui.panel.bankruptcyToPlayer, { player: playerName(game.debt.creditorId) })}
                      {' '}{ui.panel.cannotUndo}
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionMortgageInterest.toLocaleString() })}</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + (auction.currentBid + 1), maximum: '
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionMortgageInterest.toLocaleString() })}</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionBidder.cash })}</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionMortgageInterest.toLocaleString() })}</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + game.debt.amount })}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionMortgageInterest.toLocaleString() })}</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + (auction.currentBid + 1), maximum: '
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionMortgageInterest.toLocaleString() })}</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionBidder.cash })}</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionMortgageInterest.toLocaleString() })}</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <details className="panel__auction-participants">
            <summary>{ui.panel.participantsStatus}</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                        : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                      {' '}This cannot be undone.
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>Cancel</button>
                  </div>
                )}
                <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => { bankruptcyOpenerRef.current = bankruptcyTriggerRef.current; setConfirmBankruptcy(true) }}>{ui.panel.declareBankruptcy}</button>
              </>
            )}
          </div>
        </section>
      )}

      {game.phase === 'trade' && game.trade && (() => {
        const trade = game.trade
        const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
        const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
        const describeAssets = (assets: TradeAssets) => (
          <ul>
            <li>Cash: ${assets.cash.toLocaleString()}</li>
            <li>Properties: {assets.properties.length ? assets.properties.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') : 'None'}</li>
            <li>Get Out of Jail Free: {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" tabIndex={-1}>
            <h2 id="trade-handover-heading">{ui.panel.tradePassDevice}</h2>
            <p className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipientFallback}</strong>. {ui.panel.reviewBothSides}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? 'Proposer'} gives</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? 'Recipient'} gives</h3>{describeAssets(trade.request)}</section>
            </div>
            <div className="panel__trade-actions">
              <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
              <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
            </div>
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && (
        <section className="panel__trade" aria-labelledby="trade-create-heading">
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <p>{ui.panel.tradeDescription}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const proposer = game.phase === 'debt'
              ? game.players.find((candidate) => candidate.id === game.debt?.debtorId)
              : game.players[game.current]
            const cashOffer = Number(tradeOfferCash)
            const cashRequest = Number(tradeRequestCash)
            if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) ||
              cashOffer < 0 || cashRequest < 0) return
            onProposeTrade?.(Number(tradeRecipient), {
              cash: cashOffer, properties: tradeOfferProperties, jailFreeCards: tradeOfferCards,
            }, {
              cash: cashRequest, properties: tradeRequestProperties, jailFreeCards: tradeRequestCards,
            })
            setTradeOfferCash('0'); setTradeRequestCash('0')
            setTradeOfferProperties([]); setTradeRequestProperties([])
            setTradeOfferCards([]); setTradeRequestCards([])
          }}>
            <label htmlFor="trade-recipient">{ui.panel.tradeWith}</label>
            <select id="trade-recipient" required value={tradeRecipient} onChange={(event) => setTradeRecipient(event.target.value)}>
              <option value="">{ui.panel.choosePlayer}</option>
              {game.players.filter((candidate) => !candidate.bankrupt &&
                candidate.id !== (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))
                .map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
            <div className="panel__trade-sides">
              <fieldset><legend>{ui.panel.youGive}</legend>
                <label htmlFor="trade-offer-cash">Cash (available: ${(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0).toLocaleString()})</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">Cash requested</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{SPACES[index].name}{game.mortgaged.includes(index) ? ' (mortgaged)' : ''}</label>
                ))}
                <span>{ui.panel.jailFreeRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? 'Chance' : 'Community Chest'}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              Review and send offer
            </button>
          </form>
        </section>
      )}
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'jail' && (
          <>
            <button type="button" onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : ui.panel.notEnoughCash}>
              {ui.panel.payBail} ${JAIL_BAIL}
            </button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button type="button" onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button type="button" onClick={onPass}>{ui.panel.pass}</button>
          </>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players" aria-label={ui.panel.availableActions}>
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={`${p.name}, player ${playerIndex + 1}`}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
