import { useEffect, useRef, useState } from 'react'
import GameLog from './GameLog'
import { getEdition } from '../editions'
import { formatCurrency, formatCardCurrency } from '../editions/format'
import { HOUSE_COST_BY_GROUP } from '../game/rents'
import { CARDS } from '../game/cards'
import { MAX_JAIL_ATTEMPTS, MAX_HOUSES, MAX_HOTELS, availableHouseSupply, availableHotelSupply, calculateFinalStandings, jailAttemptsLeft, ownedBy, sellBuilding } from '../game/rules'
import type { Debt, GameState, TradeAssets, DeckName } from '../game/state'
import type { ComputerTurnSpeed } from '../game/ai/turn-preferences'
import { getComputerActorId } from '../game/ai/driver'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'

type GamePanelProps = {
  game: GameState
  language?: Language
  computerTurnSpeed?: ComputerTurnSpeed
  onComputerTurnSpeedChange?: (speed: ComputerTurnSpeed) => void
  computerActionsPaused?: boolean
  onToggleComputerActionsPaused?: () => void
  onSkipToHumanTurn?: () => void
  canSkipToHumanTurn?: boolean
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
  computerTurnSpeed = 'normal',
  onComputerTurnSpeedChange,
  computerActionsPaused = false,
  onToggleComputerActionsPaused,
  onSkipToHumanTurn,
  canSkipToHumanTurn = false,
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
  const edition = getEdition(game.editionId)
  const board = edition.spaces.map(({ space }) => space)
  const money = (amount: number, _locale?: Language) => formatCurrency(amount, edition, language)
  const roundMortgage = (amount: number) => edition.mortgage.rounding === 'floor'
    ? Math.floor(amount)
    : edition.mortgage.rounding === 'ceil' ? Math.ceil(amount) : Math.round(amount)
  const priceFor = (index: number) => {
    const id = edition.spaces[index]?.id
    const base = board[index]
    return edition.pricing.mode === 'custom' && id && edition.pricing.prices?.[id] !== undefined
      ? edition.pricing.prices[id]
      : base && 'price' in base ? base.price : 0
  }
  const mortgageValueFor = (index: number) => {
    const id = edition.spaces[index]?.id
    const override = edition.pricing.mode === 'custom' && id ? edition.pricing.mortgageValues?.[id] : undefined
    return override ?? roundMortgage(priceFor(index) * edition.mortgage.valueRatio)
  }
  const mortgageInterestFor = (index: number) => roundMortgage(mortgageValueFor(index) * edition.mortgage.interestRate)
  const unmortgageCostFor = (index: number) => mortgageValueFor(index) + mortgageInterestFor(index)
  const houseCostFor = (group: keyof typeof HOUSE_COST_BY_GROUP) => edition.pricing.mode === 'custom'
    ? edition.pricing.houseCosts[group]
    : HOUSE_COST_BY_GROUP[group]
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const computerActorId = getComputerActorId(game)
  const computerActor = game.players.find((player) => player.id === computerActorId)
  const computerIsThinking = Boolean(computerActor && !computerActor.bankrupt && computerActor.controller === 'computer' && !computerActionsPaused)
  // Computer speed and pause matter only while a computer player is still in the game.
  const hasComputerPlayer = game.players.some((player) => player.controller === 'computer' && !player.bankrupt)
  const [confirmBankruptcy, setConfirmBankruptcy] = useState(false)
  const [mobileTab, setMobileTab] = useState<'game' | 'players' | 'properties' | 'log'>('game')
  const [tradeSheetOpen, setTradeSheetOpen] = useState(false)
  const [revealedTrade, setRevealedTrade] = useState<GameState['trade']>(null)
  const tradeRecipientPlayer = game.trade ? game.players.find((player) => player.id === game.trade?.recipientId) : undefined
  const computerTradeRecipient = tradeRecipientPlayer?.controller === 'computer'
  const privateTradePending = game.phase === 'trade' && Boolean(game.trade) && !revealedTrade && !computerTradeRecipient
  const visibleEvents = privateTradePending
    ? game.events?.filter((event) => !(event.type === 'trade' && event.action === 'proposed' &&
      event.proposerId === game.trade?.proposerId && event.recipientId === game.trade?.recipientId))
    : game.events
  const [confirmRestart, setConfirmRestart] = useState(false)
  const restartOpenerRef = useRef<HTMLElement | null>(null)
  const restartDialogRef = useRef<HTMLElement>(null)
  const bankruptcyTriggerRef = useRef<HTMLButtonElement>(null)
  const bankruptcyOpenerRef = useRef<HTMLElement | null>(null)
  const bankruptcyDialogRef = useRef<HTMLDivElement>(null)
  const tradeDialogRef = useRef<HTMLElement>(null)
  const tradeCreateOpenerRef = useRef<HTMLElement | null>(null)
  const tradeAcceptRef = useRef<HTMLButtonElement>(null)
  const tradeCreateDialogRef = useRef<HTMLElement>(null)
  const auctionDialogRef = useRef<HTMLElement>(null)
  const debtDialogRef = useRef<HTMLElement>(null)
  const purchaseDialogRef = useRef<HTMLElement>(null)
  const jailDialogRef = useRef<HTMLElement>(null)
  const gameOverDialogRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [auctionBid, setAuctionBid] = useState('')
  const [tradeRecipient, setTradeRecipient] = useState('')
  const [tradeOfferCash, setTradeOfferCash] = useState('0')
  const [tradeRequestCash, setTradeRequestCash] = useState('0')
  const [tradeOfferProperties, setTradeOfferProperties] = useState<number[]>([])
  const [tradeRequestProperties, setTradeRequestProperties] = useState<number[]>([])
  const [tradeOfferCards, setTradeOfferCards] = useState<DeckName[]>([])
  const [tradeRequestCards, setTradeRequestCards] = useState<DeckName[]>([])
  const tradeRevealed = Boolean(game.trade && (revealedTrade === game.trade || computerTradeRecipient))
  const auction = game.phase === 'auction' ? game.auction : null
  const auctionProperty = auction ? board[auction.propertyIndex] : null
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
  const auctionMortgageInterest = auction && auctionProperty && auctionPropertyMortgaged &&
    (auctionProperty.type === 'property' || auctionProperty.type === 'railroad' || auctionProperty.type === 'utility')
    ? mortgageInterestFor(auction.propertyIndex)
    : 0
  useEffect(() => {
    const dialog = confirmRestart ? restartDialogRef.current
      : confirmBankruptcy ? bankruptcyDialogRef.current
        : game.phase === 'trade' && game.trade ? tradeDialogRef.current
          : game.phase === 'auction' ? auctionDialogRef.current
            : tradeSheetOpen && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) ? tradeCreateDialogRef.current
              : game.phase === 'debt' && mobileTab === 'game' ? debtDialogRef.current
                : game.phase === 'decision' ? purchaseDialogRef.current
                  : game.phase === 'jail' ? jailDialogRef.current
                    : game.phase === 'gameOver' ? gameOverDialogRef.current : null
    if (!dialog) return
    const activeDialog = dialog
    const previousBodyOverflow = document.body.style.overflow
    const lockPageScroll = window.matchMedia?.('(max-width: 599px)').matches ?? false
    if (lockPageScroll) document.body.style.overflow = 'hidden'
    const trigger = confirmRestart ? restartOpenerRef.current
      : confirmBankruptcy ? bankruptcyOpenerRef.current
        : tradeSheetOpen ? tradeCreateOpenerRef.current : null
    const canDismiss = confirmRestart || confirmBankruptcy ||
      (game.phase === 'trade' && Boolean(game.trade) && tradeRevealed && !computerTradeRecipient && Boolean(onRejectTrade)) ||
      tradeSheetOpen
    const dismiss = () => {
      if (confirmRestart) setConfirmRestart(false)
      else if (confirmBankruptcy) setConfirmBankruptcy(false)
      else if (game.phase === 'trade' && game.trade && !computerTradeRecipient) onRejectTrade?.()
      else if (tradeSheetOpen) setTradeSheetOpen(false)
    }
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'
    const focusable = () => Array.from(activeDialog.querySelectorAll<HTMLElement>(focusableSelector))
      .filter((element) => !element.closest('[inert], [aria-hidden="true"]') &&
        element.getAttribute('aria-disabled') !== 'true' &&
        window.getComputedStyle(element).visibility !== 'hidden' &&
        window.getComputedStyle(element).display !== 'none')
    let lastFocused: HTMLElement = activeDialog.contains(document.activeElement) && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : activeDialog
    if (!activeDialog.contains(document.activeElement)) {
      const initialFocus = activeDialog.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? focusable()[0] ?? activeDialog
      initialFocus.focus()
      lastFocused = initialFocus
    }
    function handleFocusIn(event: FocusEvent) {
      const target = event.target
      if (target instanceof HTMLElement && activeDialog.contains(target)) {
        lastFocused = target
        return
      }
      const fallback = lastFocused.isConnected && activeDialog.contains(lastFocused)
        ? lastFocused
        : focusable()[0] ?? activeDialog
      fallback.focus()
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (canDismiss) {
          event.preventDefault()
          event.stopPropagation()
          dismiss()
        }
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) {
        event.preventDefault()
        activeDialog.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (!activeDialog.contains(document.activeElement)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('focusin', handleFocusIn)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('focusin', handleFocusIn)
      if (lockPageScroll) document.body.style.overflow = previousBodyOverflow
      const dialogWasDismissed = !activeDialog.isConnected ||
        (tradeSheetOpen && activeDialog.getAttribute('data-sheet-open') !== 'true')
      if (dialogWasDismissed) {
        if (trigger?.isConnected) trigger.focus()
        else if (panelRef.current?.isConnected) panelRef.current.focus()
      }
    }
  }, [confirmRestart, confirmBankruptcy, tradeSheetOpen, game.phase, game.trade, tradeRevealed, computerTradeRecipient, mobileTab, onRejectTrade])
  useEffect(() => {
    if (game.phase === 'trade' && tradeRevealed && !computerTradeRecipient) tradeAcceptRef.current?.focus()
  }, [game.phase, game.trade, tradeRevealed, computerTradeRecipient])
  useEffect(() => {
    setAuctionBid(String((auction?.currentBid ?? 0) + 1))
  }, [auction?.currentBid, auction?.currentBidderId])
  const price = priceFor(game.players[game.current].position)
  const playerName = (id: number | null) => id === null
    ? dictionary.common.bank
    : game.players.find((player) => player.id === id)?.name ?? ui.panel.unknownPlayer
  const paymentQueue: Debt[] = game.debt
    ? [game.debt, ...game.pendingPayments]
    : []
  const finalStandings = game.phase === 'gameOver' ? calculateFinalStandings(game) : []
  const transferredMortgages = game.bankruptcySummary?.creditorName
    ? game.bankruptcySummary.properties.map((name) => edition.spaces.findIndex((candidate) => candidate.space.name === name))
        .filter((index) => index >= 0 && game.mortgaged.includes(index) && game.owners[index] !== undefined)
    : []
  const transferInterest = transferredMortgages.reduce((total, index) => {
    const candidate = board[index]
    return candidate.type === 'property' || candidate.type === 'railroad' || candidate.type === 'utility'
      ? total + mortgageInterestFor(index)
      : total
  }, 0)
  const tradeProposer = game.phase === 'debt'
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : game.players[game.current]
  const canHumanProposeTrade = tradeProposer?.controller === 'human'
  const propertyManager = game.phase === 'debt'
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : game.players[game.current]
  const manageableProperties = propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase)
    ? ownedBy(game.owners, propertyManager.id).filter((index) => {
        const space = board[index]
        return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
      })
    : []

  const propertyGroups = manageableProperties.reduce<Array<{ key: string; type: 'property' | 'railroad' | 'utility'; indexes: number[] }>>((groups, index) => {
    const space = board[index]
    if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return groups
    const key = space.type === 'property' ? space.group : space.type
    const existing = groups.find((group) => group.key === key && group.type === space.type)
    if (existing) existing.indexes.push(index)
    else groups.push({ key, type: space.type, indexes: [index] })
    return groups
  }, []).sort((a, b) => {
    const order = { property: 0, railroad: 1, utility: 2 }
    return order[a.type] - order[b.type]
  })

  return (
    <div className="panel" id="game-panel-content" data-mobile-tab-active={mobileTab} ref={panelRef} tabIndex={-1}>
      <nav className="mobile-panel-tabs" role="tablist" aria-label={language === 'pl' ? 'Nawigacja panelu gry' : language === 'es' ? 'Navegación del panel de juego' : 'Game panel navigation'} onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
        const current = tabs.indexOf(event.target as HTMLButtonElement)
        if (current < 0) return
        event.preventDefault()
        const next = event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
            : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
        const tab = tabs[next]
        setMobileTab(tab.id.replace('mobile-tab-', '') as 'game' | 'players' | 'properties' | 'log')
        tab.focus()
      }}>
        <button id="mobile-tab-game" type="button" role="tab" aria-selected={mobileTab === 'game'} aria-controls="mobile-game-panel" tabIndex={mobileTab === 'game' ? 0 : -1} onClick={() => setMobileTab('game')}>{language === 'pl' ? 'Gra' : language === 'es' ? 'Juego' : 'Game'}</button>
        <button id="mobile-tab-players" type="button" role="tab" aria-selected={mobileTab === 'players'} aria-controls="mobile-players-panel" tabIndex={mobileTab === 'players' ? 0 : -1} onClick={() => setMobileTab('players')}>{dictionary.common.players}</button>
        <button id="mobile-tab-properties" type="button" role="tab" aria-selected={mobileTab === 'properties'} aria-controls="mobile-properties-panel" tabIndex={mobileTab === 'properties' ? 0 : -1} onClick={() => setMobileTab('properties')}>{dictionary.common.properties}</button>
        <button id="mobile-tab-log" type="button" role="tab" aria-selected={mobileTab === 'log'} aria-controls="mobile-log-panel" tabIndex={mobileTab === 'log' ? 0 : -1} onClick={() => setMobileTab('log')}>{dictionary.log.title}</button>
      </nav>
      {computerActor?.controller === 'computer' && !computerActor.bankrupt && (
        <p className="panel__computer-thinking" role="status" aria-live="polite" aria-atomic="true" data-paused={computerActionsPaused}>
          <span className="panel__computer-thinking-indicator" aria-hidden="true">{computerIsThinking ? '●' : 'Ⅱ'}</span>
          {computerActionsPaused ? dictionary.game.computerPaused : dictionary.game.computerThinking.replace('{player}', computerActor.name)}
        </p>
      )}
      {hasComputerPlayer && (
        <div className="panel__computer-speed" role="group" aria-label={dictionary.game.computerSpeed}>
          <label htmlFor="computer-turn-speed">{dictionary.game.computerSpeed}</label>
          <select id="computer-turn-speed" value={computerTurnSpeed} onChange={(event) => onComputerTurnSpeedChange?.(event.target.value as ComputerTurnSpeed)}>
            <option value="slow">{dictionary.game.speedSlow}</option>
            <option value="normal">{dictionary.game.speedNormal}</option>
            <option value="fast">{dictionary.game.speedFast}</option>
            <option value="instant">{dictionary.game.speedInstant}</option>
          </select>
          <button type="button" className="panel__computer-pause" aria-pressed={computerActionsPaused} onClick={onToggleComputerActionsPaused}>
            {computerActionsPaused ? dictionary.game.resumeComputer : dictionary.game.pauseComputer}
          </button>
          {computerActionsPaused && <p className="panel__computer-paused" role="status">{dictionary.game.computerPaused}</p>}
          {canSkipToHumanTurn && <button type="button" className="panel__skip-to-human" onClick={onSkipToHumanTurn}>{dictionary.game.skipToHuman}</button>}
        </div>
      )}
      <div className="panel__navigation-actions" aria-label={language === 'pl' ? 'Dodatkowe akcje gry' : language === 'es' ? 'Acciones adicionales del juego' : 'Additional game actions'}>
        {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && (
          <button type="button" className="panel__navigation-trade" onClick={(event) => { setMobileTab('game'); tradeCreateOpenerRef.current = event?.currentTarget ?? null; setTradeSheetOpen(true) }}>{dictionary.dialogs.proposeTrade}</button>
        )}
        {game.phase === 'gameOver' ? (
          <button type="button" onClick={() => { setMobileTab('game'); onNewGame() }}>{dictionary.game.newGame}</button>
        ) : (
          <button type="button" onClick={(event) => { setMobileTab('game'); restartOpenerRef.current = event?.currentTarget ?? null; setConfirmRestart(true) }}>{dictionary.game.restart}</button>
        )}
      </div>
      <div className="panel__game-summary" data-mobile-tab="game" id="mobile-game-panel" role="tabpanel" aria-labelledby="mobile-tab-game" tabIndex={0}>
      <p className="panel__turn" aria-label={interpolate(dictionary.accessibility.currentTurn, { player: game.players[game.current].name })}>
        <span className="token" style={{ background: game.players[game.current].color }} aria-hidden="true" />{' '}
        <strong>{interpolate(dictionary.game.currentTurn, { player: game.players[game.current].name })}</strong>{' '}
        <span className="panel__turn-cash">{money(game.players[game.current].cash)}</span>
        {game.dice && (
          <span className="panel__dice" role="img" aria-label={interpolate(dictionary.accessibility.dice, { first: game.dice[0], second: game.dice[1], total: game.dice[0] + game.dice[1], suffix: game.dice[0] === game.dice[1] ? ui.panel.doublesSuffix : '' })}>
            <span className="panel__die" aria-hidden="true">{game.dice[0]}</span>
            <span className="panel__die" aria-hidden="true">{game.dice[1]}</span>
            <span className="panel__dice-total">= {game.dice[0] + game.dice[1]}{game.dice[0] === game.dice[1] ? ` (${dictionary.game.doubles})` : ''}</span>
          </span>
        )}
      </p>
      </div>
      <section className="mobile-panel-tab-content" data-mobile-tab="log" id="mobile-log-panel" role="tabpanel" aria-labelledby="mobile-tab-log" tabIndex={0}>
        <GameLog game={visibleEvents === game.events ? game : { ...game, events: visibleEvents }} language={language} />
      </section>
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
          <button type="button" hidden={confirmRestart} onClick={(event) => { restartOpenerRef.current = event.currentTarget; setConfirmRestart(true) }}>{dictionary.game.restart}</button>
        </div>
      )}
      {game.phase === 'gameOver' && (
        <section ref={gameOverDialogRef} className="panel__game-over contextual-decision mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="winner-heading" tabIndex={-1}>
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
                    <td>{money(standing.cash, language)}</td>
                    <td>{money(standing.propertyValue, language)}</td>
                    <td><strong>{money(standing.netWorth, language)}</strong></td>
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
          <p><strong>{dictionary.dialogs.creditor}:</strong> {game.bankruptcySummary.creditorName ?? dictionary.common.bank}</p>
          {game.bankruptcySummary.creditorName ? (
            <>
              <p><strong>{dictionary.dialogs.cashTransferred}:</strong> {money(game.bankruptcySummary.cash, language)}</p>
              <p><strong>{dictionary.dialogs.buildingProceeds}:</strong> {money(game.bankruptcySummary.buildingProceeds, language)}</p>
              <p><strong>{dictionary.dialogs.propertiesTransferred} ({game.bankruptcySummary.properties.length}):</strong> {game.bankruptcySummary.properties.length ? game.bankruptcySummary.properties.join(', ')  : dictionary.common.none}</p>
              {transferredMortgages.length > 0 && (
                <p role="note">{interpolate(dictionary.dialogs.mortgageInterest, { amount: money(transferInterest) })}</p>
              )}
              <p><strong>{dictionary.dialogs.cardsTransferred} ({game.bankruptcySummary.jailFreeCards.length}):</strong> {game.bankruptcySummary.jailFreeCards.length ? game.bankruptcySummary.jailFreeCards.map((deck) => deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest).join(', ')  : dictionary.common.none}</p>
            </>
          ) : (
            <>
              {game.bankruptcySummary.buildingProceeds > 0 && <p><strong>{ui.panel.buildingsLiquidated}</strong> {money(game.bankruptcySummary.buildingProceeds, language)} {ui.panel.returnedToBank}</p>}
              <p>{ui.panel.assetsReturned}</p>
            </>
          )}
        </section>
      )}
      {game.lastCard && (
        <div className={`card-draw card-draw--${game.lastCard.deck}`}>
          <strong className="card-draw__deck">
            {game.lastCard.deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}
          </strong>
          <p className="card-draw__text">{formatCardCurrency(ui.cards[game.lastCard.deck][CARDS[game.lastCard.deck].findIndex((card) => card.text === game.lastCard?.text)] ?? game.lastCard.text, edition, language)}</p>
        </div>
      )}
      {game.phase === 'jail' && !tradeSheetOpen && game.players[game.current]?.controller !== 'computer' && (
        <section ref={jailDialogRef} className="contextual-decision mobile-game-sheet panel__jail-dialog" role="dialog" aria-modal="true" aria-labelledby="jail-decision-heading" tabIndex={-1} data-game-sheet="jail">
          <h2 id="jail-decision-heading">{dictionary.game.jail}</h2>
          <p>🔒 {interpolate(ui.panel.jailStatus, { bail: money(edition.economy.jailBail), remaining: jailAttemptsLeft(game.players[game.current]), total: MAX_JAIL_ATTEMPTS })}</p>
          <div className="panel__debt-actions">
            <button type="button" onClick={onPayBail} disabled={!canPayBail} data-dialog-initial-focus>{ui.panel.payBail} {money(edition.economy.jailBail)}</button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </div>
        </section>
      )}
      {game.phase === 'decision' && !tradeSheetOpen && game.players[game.current]?.controller !== 'computer' && (
        <section ref={purchaseDialogRef} className="contextual-decision mobile-game-sheet panel__purchase-decision" role="dialog" aria-modal="true" aria-labelledby="purchase-decision-heading" aria-describedby="purchase-decision-description" tabIndex={-1} data-game-sheet="purchase">
          <h2 id="purchase-decision-heading">{ui.panel.buyProperty}</h2>
          <p id="purchase-decision-description"><strong>{spaceName}</strong> — {ui.panel.purchasePrice} {money(price, language)}</p>
          <div className="panel__debt-actions">
            <button type="button" onClick={onBuy} disabled={!canBuy} data-dialog-initial-focus>{ui.panel.buyProperty}</button>
            <button type="button" className="board-center-actions__secondary" onClick={onPass}>{ui.panel.pass}</button>
          </div>
        </section>
      )}
      {game.phase === 'auction' && auction && auctionProperty && (
        <section ref={auctionDialogRef} className="panel__auction mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="auction-heading" tabIndex={-1} data-game-sheet="auction" data-auction-kind={isBankAuction ? 'bankruptcy' : 'declined-property'}>
          <h2 id="auction-heading">{isBankAuction ? ui.panel.auctionTitleBankruptcy : ui.panel.auctionTitleProperty}</h2>
          {isBankAuction && (
            <p className="panel__auction-queue">
              {ui.panel.bankAuctionLabel} {game.bankAuctionQueue?.propertyIndices.length === 0 ? ui.panel.finalProperty : ui.panel.moreAuctionProperties}
              {game.bankAuctionQueue && game.bankAuctionQueue.propertyIndices.length > 0 &&
                ` (${game.bankAuctionQueue.propertyIndices.length} ${ui.panel.remaining})`}
            </p>
          )}
          <p className="panel__auction-property"><strong>{auctionProperty.name}</strong>
            {'price' in auctionProperty && <span> {ui.panel.listedPrice} {money(priceFor(auction.propertyIndex))}</span>}
          </p>
          <p className="panel__auction-mortgage">
            {auctionPropertyMortgaged
              ? <>{interpolate(ui.panel.mortgageRetained, { amount: money(auctionMortgageInterest) })}</>
              : ui.panel.noMortgage}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>{ui.panel.currentOffer}</dt><dd>{money(auction.currentBid, language)}</dd></div>
            <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : ui.panel.noBids}</dd></div>
            <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? ui.panel.auctionComplete}</dd></div>
            <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? money(auctionBidder.cash) : '—'}</dd></div>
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
                <label htmlFor="auction-bid">{interpolate(ui.panel.offerRange, { minimum: money(auction.currentBid + 1), maximum: money(auctionBidder.cash) })}</label>
                <input id="auction-bid" name="bid" type="number" data-dialog-initial-focus inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  {ui.panel.raiseOffer}
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  {ui.panel.dropOut}
                </button>
              </form>
              <p className="panel__auction-hint">{interpolate(ui.panel.passDeviceTo, { player: auctionBidder.name })}</p>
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
                  <span>{participantPlayer.name} — {money(participantPlayer.cash, language)}</span>
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section ref={debtDialogRef} className="panel__debt mobile-game-sheet" role={mobileTab === 'game' && !tradeSheetOpen ? "dialog" : "region"} aria-modal={mobileTab === 'game' && !tradeSheetOpen ? true : undefined} aria-labelledby="debt-heading" tabIndex={-1} data-game-sheet="debt" data-sheet-open={mobileTab === 'game' && !tradeSheetOpen}>
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} {ui.panel.resumesAfterQueue}</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> {money(game.debt.amount, language)}</p>
          <button type="button" className="panel__debt-manage" onClick={() => setMobileTab('properties')} data-dialog-initial-focus>
            {dictionary.common.properties}
          </button>
          <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
            <h3>{interpolate(ui.panel.remainingPaymentQueue, { count: paymentQueue.length })}</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? ui.panel.next : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> {ui.panel.pays} {playerName(payment.creditorId)} — {money(payment.amount, language)}
                    {index === 0 && <span className="panel__queue-current"> {ui.panel.currentObligation}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : ui.panel.notEnoughCash}>
              {interpolate(ui.panel.settleDebt, { amount: money(game.debt.amount) })}
            </button>
            {!canPayDebt && (
              <>
                {confirmBankruptcy && (
                  <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                    <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                    <p>
                      {game.debt.creditorId === null
                        ? ui.panel.bankruptcyToBank
                        : interpolate(ui.panel.bankruptcyToPlayer, { player: playerName(game.debt.creditorId) })}
                      {' '}{ui.panel.bankruptcyCannotUndo}
                    </p>
                    <button type="button" onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>{ui.panel.confirmBankruptcy}</button>
                    <button type="button" onClick={() => setConfirmBankruptcy(false)} data-dialog-initial-focus>{dictionary.common.cancel}</button>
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
            <li>{ui.panel.tradeCash} {money(assets.cash, language)}</li>
            <li>{ui.panel.tradeProperties} {assets.properties.length ? assets.properties.map((index) => board[index]?.name ?? dictionary.common.unknownProperty).join(', ') : dictionary.common.none}</li>
            <li>{ui.panel.tradeJailCards} {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest).join(', ') : dictionary.common.none}</li>
          </ul>
        )
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" aria-describedby="trade-handover-instructions" tabIndex={-1} data-game-sheet="trade-confirmation">
            <h2 id="trade-handover-heading">{computerTradeRecipient ? (language === 'pl' ? 'Oferta wymiany' : language === 'es' ? 'Oferta de intercambio' : 'Trade offer') : ui.panel.tradeOfferPass}</h2>
            {!tradeRevealed ? (
              <div className="panel__trade-handover-gate" data-trade-private="true">
                <p id="trade-handover-instructions" className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipient}</strong>.</p>
                <p>{ui.panel.reviewTrade}</p>
                <button type="button" className="panel__trade-reveal" onClick={() => setRevealedTrade(trade)} data-dialog-initial-focus>
                  {recipient?.name ?? ui.panel.recipient} — {dictionary.common.continue}
                </button>
              </div>
            ) : (
              <>
            <p id="trade-handover-instructions" className="panel__trade-hint">{ui.panel.reviewTrade}</p>
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? ui.panel.proposer} {ui.panel.gives}</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? ui.panel.recipientLabel} {ui.panel.gives}</h3>{describeAssets(trade.request)}</section>
            </div>
            {computerTradeRecipient ? (
              <p className="panel__trade-hint" role="status">
                {language === 'pl' ? 'Komputer analizuje ofertę…' : language === 'es' ? 'El ordenador está evaluando la oferta…' : 'The computer is evaluating the offer…'}
              </p>
            ) : (
              <div className="panel__trade-actions">
                <button ref={tradeAcceptRef} type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
                <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
              </div>
            )}
              </>
            )}
          </section>
        )
      })()}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && (
        <button type="button" className="panel__trade-launch" onClick={(event) => { setMobileTab('game'); tradeCreateOpenerRef.current = event.currentTarget; setTradeSheetOpen(true) }}>{dictionary.dialogs.proposeTrade}</button>
      )}
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && (
        <section ref={tradeCreateDialogRef} className="panel__trade mobile-game-sheet" role={tradeSheetOpen ? "dialog" : "region"} aria-modal={tradeSheetOpen ? true : undefined} aria-labelledby="trade-create-heading" tabIndex={-1} data-game-sheet="trade-create" data-sheet-open={tradeSheetOpen}>
          <h2 id="trade-create-heading">{dictionary.dialogs.proposeTrade}</h2>
          <button type="button" className="mobile-game-sheet__close" onClick={() => setTradeSheetOpen(false)}>{dictionary.common.close}</button>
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
            setTradeSheetOpen(false)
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
                <label htmlFor="trade-offer-cash">{interpolate(ui.panel.cashAvailable, { amount: money(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.cash ?? 0, language) })}</label>
                <input id="trade-offer-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeOfferCash} onChange={(event) => setTradeOfferCash(event.target.value)} />
                <span>{ui.panel.properties}</span>
                {ownedBy(game.owners, game.phase === 'debt' ? game.debt?.debtorId ?? -1 : game.players[game.current].id).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferProperties.includes(index)}
                    onChange={(event) => setTradeOfferProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{board[index].name}{game.mortgaged.includes(index) ? ui.panel.mortgagedSuffix : ''}</label>
                ))}
                <span>{ui.panel.jailCards}</span>
                {(game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeOfferCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === (game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeOfferCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}</label>
                ))}
              </fieldset>
              <fieldset><legend>{ui.panel.youReceive}</legend>
                <label htmlFor="trade-request-cash">{ui.panel.cashRequested}</label>
                <input id="trade-request-cash" type="number" min="0" step="1" inputMode="numeric" required value={tradeRequestCash} onChange={(event) => setTradeRequestCash(event.target.value)} />
                <span>{ui.panel.propertiesRequested}</span>
                {tradeRecipient !== '' && ownedBy(game.owners, Number(tradeRecipient)).map((index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestProperties.includes(index)}
                    onChange={(event) => setTradeRequestProperties((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />{board[index].name}{game.mortgaged.includes(index) ? ui.panel.mortgagedSuffix : ''}</label>
                ))}
                <span>{ui.panel.jailCardsRequested}</span>
                {(game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards ?? []).map((deck, index) => (
                  <label className="panel__trade-check" key={index}><input type="checkbox" checked={tradeRequestCards.filter((card) => card === deck).length > (game.players.find((candidate) => candidate.id === Number(tradeRecipient))?.jailFreeCards.slice(0, index + 1).filter((card) => card === deck).length ?? 0) - 1}
                    onChange={(event) => setTradeRequestCards((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />{deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}</label>
                ))}
              </fieldset>
            </div>
            <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
            <button type="submit" disabled={!tradeRecipient || (!Number(tradeOfferCash) && !Number(tradeRequestCash) &&
              !tradeOfferProperties.length && !tradeRequestProperties.length && !tradeOfferCards.length && !tradeRequestCards.length)}>
              {ui.panel.reviewSendOffer}
            </button>
          </form>
        </section>
      )}
      <div className={`mobile-action-bar${computerActor?.controller === 'computer' && !computerActor.bankrupt ? ' mobile-action-bar--computer' : ''}`} role="region" aria-label={ui.panel.availableActions}>
        <div className="mobile-action-bar__status">
          <span className="token" style={{ background: game.players.find((player) => player.id === (game.phase === 'debt' && game.debt ? game.debt.debtorId : game.phase === 'auction' && auctionBidder ? auctionBidder.id : game.players[game.current].id))?.color }} aria-hidden="true" />
          <strong>{playerName(game.phase === 'debt' && game.debt ? game.debt.debtorId : game.phase === 'auction' && auctionBidder ? auctionBidder.id : game.players[game.current].id)}</strong>
          {game.dice && <span className="panel__dice" aria-label={interpolate(dictionary.accessibility.dice, { first: game.dice[0], second: game.dice[1], total: game.dice[0] + game.dice[1], suffix: game.dice[0] === game.dice[1] ? ui.panel.doublesSuffix : '' })}>
            <span className="panel__die">{game.dice[0]}</span><span className="panel__die">{game.dice[1]}</span>
          </span>}
        </div>
        <div className="mobile-action-bar__actions" role="group">
          {computerActor?.controller === 'computer' && !computerActor.bankrupt && (
            <>
              <select id="mobile-computer-turn-speed" aria-label={dictionary.game.computerSpeed} value={computerTurnSpeed} onChange={(event) => onComputerTurnSpeedChange?.(event.target.value as ComputerTurnSpeed)}>
                <option value="slow">{dictionary.game.speedSlow}</option>
                <option value="normal">{dictionary.game.speedNormal}</option>
                <option value="fast">{dictionary.game.speedFast}</option>
                <option value="instant">{dictionary.game.speedInstant}</option>
              </select>
              <button type="button" aria-pressed={computerActionsPaused} onClick={onToggleComputerActionsPaused}>
                {computerActionsPaused ? dictionary.game.resumeComputer : dictionary.game.pauseComputer}
              </button>
              {canSkipToHumanTurn && <button type="button" onClick={onSkipToHumanTurn}>{dictionary.game.skipToHuman}</button>}
            </>
          )}
          {game.phase === 'roll' && <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>}
          {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
          {game.phase === 'auction' && auction && auctionBidder && <>
            <input aria-label={ui.panel.raiseOffer} type="number" inputMode="numeric" min={auction.currentBid + 1} max={auctionBidder.cash} step="1" value={auctionBid} onChange={(event) => setAuctionBid(event.target.value)} />
            <button type="button" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash} onClick={() => onAuctionBid(auctionBidder.id, Number(auctionBid))}>{ui.panel.raiseOffer}</button>
            <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>{ui.panel.dropOut}</button>
          </>}
          {game.phase === 'debt' && game.debt && <>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt}>{interpolate(ui.panel.settleDebt, { amount: money(game.debt.amount) })}</button>
            {!canPayDebt && <button type="button" onClick={() => setConfirmBankruptcy(true)}>{ui.panel.declareBankruptcy}</button>}
          </>}
          {game.phase === 'trade' && tradeRevealed && !computerTradeRecipient && <>
            <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
            <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()}>{dictionary.dialogs.rejectTrade}</button>
          </>}
        </div>
      </div>
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>        {game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" data-mobile-tab="properties" id="mobile-properties-panel" role="tabpanel" aria-labelledby="mobile-tab-properties" tabIndex={0}>
          <h2 id="manage-properties-heading">{interpolate(ui.panel.manageProperties, { player: propertyManager.name })}</h2>
          <p>{interpolate(ui.panel.bankHouseSupply, { available: availableHouseSupply(game), total: MAX_HOUSES })}</p>
          <p>{interpolate(ui.panel.bankHotelSupply, { available: availableHotelSupply(game), total: MAX_HOTELS })}</p>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <div className="panel__property-groups">
              {propertyGroups.map((group) => (
                <section
                  key={group.key}
                  className={`panel__property-group panel__property-group--${group.type}`}
                  data-property-group={group.key}
                  aria-label={group.type === 'property'
                    ? group.key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())
                    : group.type === 'railroad' ? dictionary.property.railroadCount : dictionary.property.utilityCount}
                >
                  {group.type === 'property' && (
                    <h3 className="panel__property-group-title">
                      {group.key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}
                    </h3>
                  )}
                  <ul className="panel__property-list">
                    {group.indexes.map((index) => {
                const space = board[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? board.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? houseCostFor(space.group) : 0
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
                  ? ui.panel.housesOwnTurn
                  : !groupIsBuildable
                    ? ui.panel.ownColourGroup
                    : developmentLevel >= 4
                      ? ui.panel.fourHouses
                      : availableHouseSupply(game) < 1
                        ? ui.panel.noHouses
                        : propertyManager.cash < houseCost
                          ? ui.panel.notEnoughCashHouse
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? ui.panel.buildEvenly
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? ui.panel.hotelsOwnTurn
                  : !groupIsBuildable
                    ? ui.panel.ownColourGroup
                    : !groupFullyDeveloped
                      ? ui.panel.fourHouseHotel
                      : development === 'hotel'
                        ? ui.panel.hasHotel
                        : availableHotelSupply(game) < 1
                          ? ui.panel.noHotels
                          : propertyManager.cash < houseCost
                            ? ui.panel.notEnoughCashHotel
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
                const releaseCost = unmortgageCostFor(index)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                const developmentStatus = space.type === 'property'
                  ? development === 'hotel'
                    ? ui.panel.hotel
                    : interpolate(ui.panel.housesOf, { count: development })
                  : null
                const notMortgagedStatus = ui.panel.notMortgaged || (language === 'pl' ? 'Bez hipoteki' : language === 'es' ? 'Sin hipoteca' : 'Not mortgaged')
                const status = mortgaged
                  ? ui.panel.mortgaged
                  : developmentStatus
                    ? `${notMortgagedStatus} · ${developmentStatus}`
                    : notMortgagedStatus
                return (
                  <li
                    key={index}
                    className="panel__property-item"
                    data-space-index={index}
                    data-development-level={space.type === 'property' ? development : undefined}
                    data-mortgaged={mortgaged}
                  >
                    <article className="panel__property-card">
                      <header className="panel__property-header">
                        <span
                          className={space.type === 'property' ? `panel__property-swatch space--group-${space.group}` : 'panel__property-swatch panel__property-swatch--plain'}
                          aria-hidden="true"
                        />
                        <strong className="panel__property-name">{space.name}</strong>
                        <span className="panel__property-status">{ui.panel.status} {status}</span>
                      </header>
                      <dl className="panel__property-details">
                        <div>
                          <dt>{ui.panel.purchasePrice}</dt>
                          <dd>{money(priceFor(index))}</dd>
                        </div>
                        <div>
                          <dt>{ui.panel.mortgageValue}</dt>
                          <dd>{money(mortgageValueFor(index))}</dd>
                        </div>
                        {mortgaged && (
                          <div>
                            <dt>{ui.panel.unmortgageCost}</dt>
                            <dd>{money(releaseCost, language)}</dd>
                          </div>
                        )}
                        {space.type === 'property' && (
                          <>
                            <div>
                              <dt>{ui.panel.development}</dt>
                              <dd>{development === 'hotel' ? ui.panel.hotel : interpolate(ui.panel.housesOf, { count: development })}</dd>
                            </div>
                            <div>
                              <dt>{ui.panel.houseCost}</dt>
                              <dd>{money(houseCost, language)}</dd>
                            </div>
                            <div>
                              <dt>{ui.panel.hotelUpgradeCost}</dt>
                              <dd>{money(houseCost, language)}</dd>
                            </div>
                          </>
                        )}
                      </dl>
                      <div className="panel__property-actions">
                        {space.type === 'property' && (
                          <>
                            <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                              title={canBuildHouse ? undefined : buildDisabledReason}>
                              {interpolate(ui.panel.buildHouseWithCost, { amount: money(houseCost, language) })}
                            </button>
                            <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                              title={canBuildHotel ? undefined : hotelDisabledReason}>
                              {interpolate(ui.panel.buildHotelWithCost, { amount: money(houseCost, language) })}
                            </button>
                            {game.phase === 'debt' && hasDevelopment && (
                              <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                                title={canSellBuilding ? undefined : ui.panel.buildingCannotSell}>
                                {interpolate(ui.panel.sellBuildingWithCost, { amount: money(Math.floor(houseCost / 2), language) })}
                              </button>
                            )}
                          </>
                        )}
                        {mortgaged ? (
                          <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                            title={canUnmortgage ? undefined : !debtActionAllowed ? ui.panel.unmortgageDebt : ui.panel.notEnoughCashUnmortgage}>
                            {interpolate(ui.panel.unmortgageAction, { amount: money(releaseCost, language) })}
                          </button>
                        ) : (
                          <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>{ui.panel.mortgage}</button>
                        )}
                      </div>
                    </article>
                  </li>
                )
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>
      )}
      <div data-mobile-tab="players" id="mobile-players-panel" role="tabpanel" aria-labelledby="mobile-tab-players" tabIndex={0} aria-label={dictionary.common.players}>
        <ul className="panel__players" role="list">
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined} aria-current={p.id === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={interpolate(ui.panel.playerToken, { player: p.name, number: playerIndex + 1 }) + (p.controller === 'computer' ? `, ${ui.computerPlayer}, ${p.difficulty === 'easy' ? ui.difficultyEasy : p.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal}` : '')}>{playerIndex + 1}</span>{' '}
              <strong>{p.name}</strong>{p.controller === 'computer' && <span className="panel__computer-label"> <span aria-hidden="true">🤖</span> ({ui.computerPlayer} · {p.difficulty === 'easy' ? ui.difficultyEasy : p.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal})</span>} — {money(p.cash, language)}{p.bankrupt && <span className="panel__debt"> {ui.panel.bankrupt}</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}{interpolate(ui.panel.inJail, { remaining: jailAttemptsLeft(p) })}
                </span>
              )}
              {!(game.phase === 'trade' && game.trade && !tradeRevealed) && p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> {interpolate(ui.panel.owesQueued, { amount: money(owed, language) })}</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> {ui.panel.mustActNow}</span>}
              {game.phase === 'trade' && game.trade && !tradeRevealed ? (
                <div className="panel__owned">{ui.panel.reviewTrade}</div>
              ) : (
                <div className="panel__owned">
                  {owned.length === 0 ? ui.panel.noProperties : owned.map((i) => board[i].name).join(', ')}
                </div>
              )}
            </li>
          )
        })}
        </ul>
      </div>
    </div>
  )
}