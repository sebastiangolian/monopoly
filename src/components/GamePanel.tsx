import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import BackToClose from './BackToClose'
import NetWorthChart from './NetWorthChart'
import { useKeepFocus } from './useKeepFocus'
import { useInputInView } from './useInputInView'
import type { CardStop } from './movements'
import GameLog from './GameLog'
import GameStatistics from './GameStatistics'
import GroupProgress from './GroupProgress'
import MoneyTransfer from './MoneyTransfer'
import RentStrip from './RentStrip'
import { SpaceIcon } from './SpaceIcon'
import TabIcon from './TabIcon'
import { hyphenateSpaceName } from './phoneSpaceLabel'
import TokenFigure from './TokenFigure'
import TradeOutcome from './TradeOutcome'
import TradeProposalForm from './TradeProposalForm'
import { getGroupMove } from './propertyMoves'
import ShareResult from './ShareResult'
import { isTouchDevice } from './touchDevice'
import { useSteadyTap } from './useSteadyTap'
import { AUTO_END_TURN_DELAY_MS } from './autoEndTurn'
import BuildingIcon from './BuildingIcon'
import CashList from './CashList'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { HOUSE_COST_BY_GROUP } from '../game/rents'
import { MAX_JAIL_ATTEMPTS, MAX_HOUSES, MAX_HOTELS, availableHouseSupply, availableHotelSupply, calculateFinalStandings, calculateNetWorth, jailAttemptsLeft, ownedBy, sellBuilding } from '../game/rules'
import type { PropertyGroup } from '../board/types'
import type { Debt, DeckName, GameState, TradeAssets } from '../game/state'
import type { ComputerTurnSpeed } from '../game/ai/turn-preferences'
import { getComputerActorId } from '../game/ai/driver'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getCardText } from '../i18n/cardText'
import { getUi, interpolate } from '../i18n/ui'

/** One-tap raises offered in an auction. */
const AUCTION_RAISES = [10, 50, 100] as const
/** Pieces of confetti over the winner; each takes its place, colour and delay from its index. */
const CONFETTI_COUNT = 18

type GamePanelProps = {
  game: GameState
  language?: Language
  /** The phone layout: tabs open as sheets over the board, and the action bar holds Propose trade. */
  phone?: boolean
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
  /** One building on every street of the colour. */
  onBuildGroup?: (index: number) => void
  onSellBuilding: (index: number) => void
  onProposeTrade?: (recipientId: number, offer: TradeAssets, request: TradeAssets) => void
  onAcceptTrade?: () => void
  onRejectTrade?: () => void
  onNewGame: () => void
  onRestart: () => void
  /** A piece is on its way: the next roll has to wait for it. */
  moving?: boolean
  /** Increments when Restart is chosen in the header's Settings menu (Stage 56). */
  restartRequest?: number
  /** A new object opens the trade form with that property of another player already chosen. */
  tradeRequest?: { index: number } | null
  /** A piece waits on a card space until the card has been read. */
  cardStop?: CardStop | null
  /** The card event that was already shown that way. */
  readCardId?: number
  /** Ends a person's turn by itself once nothing has to be decided. */
  autoEndTurn?: boolean
}

export default function GamePanel({
  game,
  language = 'en',
  phone = false,
  moving = false,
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
  onBuildGroup,
  onSellBuilding,
  onProposeTrade,
  onAcceptTrade,
  onRejectTrade,
  onNewGame,
  onRestart,
  restartRequest = 0,
  tradeRequest = null,
  cardStop = null,
  readCardId = 0,
  autoEndTurn = false,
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
  const computerActs = Boolean(computerActor && !computerActor.bankrupt && computerActor.controller === 'computer')
  const computerIsThinking = computerActs && !computerActionsPaused
  // Computer speed and pause matter only while a computer player is still in the game.
  const hasComputerPlayer = game.players.some((player) => player.controller === 'computer' && !player.bankrupt)
  // On a phone the decision sheets lie over the table; they leave it free while a piece moves or its card is read.
  const sheetsWait = phone && moving
  const [confirmBankruptcy, setConfirmBankruptcy] = useState(false)
  const [mobileTab, setMobileTab] = useState<'game' | 'players' | 'properties' | 'log'>('game')
  const [tradeSheetOpen, setTradeSheetOpen] = useState(false)
  // Phones show a drawn card and a bankruptcy summary over the board; each stays closed, also when both are there.
  const [closedNotices, setClosedNotices] = useState<readonly object[]>([])
  function noticeClose(notice: object) {
    if (!phone) return null
    return <button type="button" className="panel__notice-close" onClick={() => setClosedNotices((closed) => [...closed, notice])}>{getDictionary(language).common.continue}</button>
  }
  const cardDialogRef = useRef<HTMLDivElement>(null)
  // The game goes on only when this person has read the card.
  const cardWaits = Boolean(cardStop?.resume)
  const lastDrawnCardId = game.events?.findLast((event) => event.type === 'cardDrawn')?.id
  const drawnCard = (deck: DeckName, text: string, close: ReactNode, waits = false) => (
    <div className={`card-draw card-draw--${deck} panel__notice`} {...(waits && { ref: cardDialogRef, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'waiting-card-deck', 'aria-describedby': 'waiting-card-text', tabIndex: -1 })}>
      <span className="card-draw__figure" aria-hidden="true"><SpaceIcon name={deck === 'chance' ? 'chance' : 'community'} /></span>
      <strong className="card-draw__deck" id={waits ? 'waiting-card-deck' : undefined}>{deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}</strong>
      <p className="card-draw__text" id={waits ? 'waiting-card-text' : undefined}>{getCardText(edition, deck, edition.decks[deck].findIndex((card) => card.text === text), language) || text}</p>
      {close}
    </div>
  )
  // The debt dialog shows on every tab. Its Properties button sets this key to hide that one debt
  // while the player mortgages or sells; the Game tab or a different debt shows the dialog again.
  const [hiddenDebtKey, setHiddenDebtKey] = useState<string | null>(null)
  const debtKey = game.phase === 'debt' && game.debt
    ? `${game.debt.debtorId}:${game.debt.creditorId}:${game.debt.amount}`
    : null
  // Once the debt is settled, forget the hidden one so a later identical debt opens again.
  if (debtKey === null && hiddenDebtKey !== null) setHiddenDebtKey(null)
  const debtSheetOpen = debtKey !== null && debtKey !== hiddenDebtKey && !tradeSheetOpen && !sheetsWait
  const selectTab = (tab: 'game' | 'players' | 'properties' | 'log') => {
    if (tab === 'game') setHiddenDebtKey(null)
    setMobileTab(tab)
  }
  const [revealedTrade, setRevealedTrade] = useState<GameState['trade']>(null)
  const tradeRecipientPlayer = game.trade ? game.players.find((player) => player.id === game.trade?.recipientId) : undefined
  const computerTradeRecipient = tradeRecipientPlayer?.controller === 'computer'
  // Handing the device over makes sense only when at least two people play on it.
  const sharedDevice = game.players.filter((player) => player.controller !== 'computer' && !player.bankrupt).length > 1
  const privateTradePending = game.phase === 'trade' && Boolean(game.trade) && revealedTrade !== game.trade && !computerTradeRecipient && sharedDevice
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
  const actionBarRef = useRef<HTMLDivElement>(null)
  const [auctionBid, setAuctionBid] = useState('')
  const tradeRevealed = Boolean(game.trade && (revealedTrade === game.trade || computerTradeRecipient || !sharedDevice))
  const auction = game.phase === 'auction' ? game.auction : null
  const auctionProperty = auction ? board[auction.propertyIndex] : null
  const auctionBidder = auction?.currentBidderId === null || !auction
    ? undefined
    : game.players.find((player) => player.id === auction.currentBidderId)
  // A computer places its own bid; people wait with the controls in place, so nothing jumps.
  const computerBids = auctionBidder?.controller === 'computer'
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
      : cardWaits ? cardDialogRef.current
      : confirmBankruptcy ? bankruptcyDialogRef.current
        : game.phase === 'trade' && game.trade ? tradeDialogRef.current
          : game.phase === 'auction' && !sheetsWait ? auctionDialogRef.current
            : tradeSheetOpen && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) ? tradeCreateDialogRef.current
              : game.phase === 'debt' && debtSheetOpen ? debtDialogRef.current
                : game.phase === 'decision' && !sheetsWait ? purchaseDialogRef.current
                  : game.phase === 'jail' && !sheetsWait ? jailDialogRef.current
                    : game.phase === 'gameOver' ? gameOverDialogRef.current : null
    if (!dialog) return
    const activeDialog = dialog
    const previousBodyOverflow = document.body.style.overflow
    const lockPageScroll = window.matchMedia?.('(max-width: 599px), (max-width: 899px) and (orientation: portrait)').matches ?? false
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
      // An offer and the result of a game are read from the top, also when the button is further down.
      initialFocus.focus({ preventScroll: game.phase === 'trade' || game.phase === 'gameOver' })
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
  }, [confirmRestart, confirmBankruptcy, tradeSheetOpen, game.phase, game.trade, tradeRevealed, computerTradeRecipient, mobileTab, debtSheetOpen, sheetsWait, cardWaits, onRejectTrade])
  useEffect(() => {
    if (game.phase !== 'trade' || !tradeRevealed || computerTradeRecipient) return
    tradeAcceptRef.current?.focus({ preventScroll: true })
    // The screen that hands the device over may have been scrolled to its button.
    if (tradeDialogRef.current) tradeDialogRef.current.scrollTop = 0
  }, [game.phase, game.trade, tradeRevealed, computerTradeRecipient])
  useKeepFocus(phone, panelRef, actionBarRef)
  useInputInView()
  // Only a new request opens the confirmation; a panel mounted for a new game ignores old ones.
  const handledRestartRequest = useRef(restartRequest)
  useEffect(() => {
    if (handledRestartRequest.current == null) handledRestartRequest.current = restartRequest
    if (restartRequest === handledRestartRequest.current) return
    handledRestartRequest.current = restartRequest
    setMobileTab('game')
    // Focus returns to the Settings button that holds the Restart action.
    restartOpenerRef.current = document.querySelector<HTMLElement>('.header__settings-button')
    setConfirmRestart(true)
  }, [restartRequest])
  // A trade asked for on the board opens the form with the wanted property chosen.
  const handledTradeRequest = useRef(tradeRequest)
  const [wantedProperty, setWantedProperty] = useState<number | null>(null)
  useEffect(() => {
    if (!tradeRequest || tradeRequest === handledTradeRequest.current) return
    handledTradeRequest.current = tradeRequest
    setMobileTab('game')
    tradeCreateOpenerRef.current = document.querySelectorAll<HTMLElement>('.board .space')[tradeRequest.index]?.querySelector<HTMLElement>('.space__details-trigger') ?? null
    setWantedProperty(tradeRequest.index)
    setTradeSheetOpen(true)
  }, [tradeRequest])
  useEffect(() => { if (!tradeSheetOpen) setWantedProperty(null) }, [tradeSheetOpen])
  // Automatic end of turn: any touch or key keeps the turn until the player ends it.
  const [turnKept, setTurnKept] = useState(false)
  if (turnKept && game.phase !== 'endTurn') setTurnKept(false)
  const turnEndsItself = autoEndTurn && !turnKept && game.phase === 'endTurn' && !computerActs &&
    mobileTab === 'game' && !tradeSheetOpen && !confirmRestart
  const isSteady = useSteadyTap()
  const onEndTurnRef = useRef(onEndTurn)
  useEffect(() => { onEndTurnRef.current = onEndTurn })
  useEffect(() => {
    if (!turnEndsItself) return
    const keepTurn = () => setTurnKept(true)
    // The details of a space can be open since before the end of the move; its buttons need time too.
    const timeout = window.setTimeout(() => {
      if (document.querySelector('.space-dialog')) keepTurn()
      else onEndTurnRef.current()
    }, AUTO_END_TURN_DELAY_MS)
    document.addEventListener('pointerdown', keepTurn)
    document.addEventListener('keydown', keepTurn)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('pointerdown', keepTurn)
      document.removeEventListener('keydown', keepTurn)
    }
  }, [turnEndsItself, game.current])
  useEffect(() => {
    setAuctionBid(String((auction?.currentBid ?? 0) + 1))
  }, [auction?.currentBid, auction?.currentBidderId])
  const price = priceFor(game.players[game.current].position)
  const purchaseSpace = board[game.players[game.current].position]
  const playerName = (id: number | null) => id === null
    ? dictionary.common.bank
    : game.players.find((player) => player.id === id)?.name ?? ui.panel.unknownPlayer
  const paymentQueue: Debt[] = game.debt
    ? [game.debt, ...game.pendingPayments]
    : []
  // More than one player left at the end means that the round limit decided the game.
  const endedByRoundLimit = game.phase === 'gameOver' && game.players.filter((player) => !player.bankrupt).length > 1
  const standingToken = (playerId: number) => {
    const index = game.players.findIndex((player) => player.id === playerId)
    return (
      <span className="panel__standings-token" data-player-number={index + 1} style={{ '--player-color': game.players[index]?.color } as CSSProperties} aria-hidden="true">
        <TokenFigure index={index} />
      </span>
    )
  }
  const winnerIndex = game.players.findIndex((player) => player.id === game.winnerId)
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

  // The player whose decision the game waits for.
  const actionPlayer = game.phase === 'debt' && game.debt
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : game.phase === 'auction' && auctionBidder ? auctionBidder : game.players[game.current]

  // Stage 58: Players tab helpers – plural-aware jail status and owned properties by colour group.
  const jailPlural = new Intl.PluralRules(language)
  const jailStatusText = (remaining: number) => {
    const category = jailPlural.select(remaining)
    const template = category === 'one' ? ui.panel.inJailOne
      : category === 'few' ? ui.panel.inJailFew
        : category === 'many' ? ui.panel.inJailMany : ui.panel.inJailOther
    return interpolate(template, { remaining })
  }
  const groupOwned = (indexes: number[]) => {
    const typeOrder = { property: 0, railroad: 1, utility: 2 } as const
    const groups: Array<{ key: string; order: number; first: number; indexes: number[] }> = []
    for (const index of indexes) {
      const space = board[index]
      if (!space || (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility')) continue
      const key = space.type === 'property' ? space.group : space.type
      const group = groups.find((candidate) => candidate.key === key)
      if (group) group.indexes.push(index)
      else groups.push({ key, order: typeOrder[space.type], first: index, indexes: [index] })
    }
    for (const group of groups) {
      group.indexes.sort((a, b) => a - b)
      group.first = group.indexes[0]
    }
    return groups.sort((a, b) => a.order - b.order || a.first - b.first)
  }

  return (
    <div className="panel" id="game-panel-content" data-mobile-tab-active={mobileTab} ref={panelRef} tabIndex={-1}>
      {/* An offer or a decision is never answered by a back gesture; only what the player opened closes. */}
      {phone && mobileTab !== 'game' && <BackToClose below onClose={() => selectTab('game')} />}
      {tradeSheetOpen && <BackToClose onClose={() => setTradeSheetOpen(false)} />}
      {confirmRestart && <BackToClose onClose={() => setConfirmRestart(false)} />}
      {confirmBankruptcy && <BackToClose onClose={() => setConfirmBankruptcy(false)} />}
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
        selectTab(tab.id.replace('mobile-tab-', '') as 'game' | 'players' | 'properties' | 'log')
        tab.focus()
      }}>
        <button id="mobile-tab-game" type="button" role="tab" aria-selected={mobileTab === 'game'} aria-controls="mobile-game-panel" tabIndex={mobileTab === 'game' ? 0 : -1} onClick={() => selectTab('game')}><TabIcon name="game" /><span>{ui.panel.tabGame}</span></button>
        <button id="mobile-tab-players" type="button" role="tab" aria-selected={mobileTab === 'players'} aria-controls="mobile-players-panel" tabIndex={mobileTab === 'players' ? 0 : -1} onClick={() => selectTab(phone && mobileTab === 'players' ? 'game' : 'players')}><TabIcon name="players" /><span>{ui.panel.tabPlayers}</span></button>
        <button id="mobile-tab-properties" type="button" role="tab" aria-selected={mobileTab === 'properties'} aria-controls="mobile-properties-panel" tabIndex={mobileTab === 'properties' ? 0 : -1} onClick={() => selectTab(phone && mobileTab === 'properties' ? 'game' : 'properties')}><TabIcon name="properties" /><span>{ui.panel.tabProperties}</span></button>
        <button id="mobile-tab-log" type="button" role="tab" aria-selected={mobileTab === 'log'} aria-controls="mobile-log-panel" tabIndex={mobileTab === 'log' ? 0 : -1} onClick={() => selectTab(phone && mobileTab === 'log' ? 'game' : 'log')}><TabIcon name="log" /><span>{ui.panel.tabLog}</span></button>
      </nav>
      {computerActor?.controller === 'computer' && !computerActor.bankrupt && (
        <p className="panel__computer-thinking" role="status" aria-live="polite" aria-atomic="true" data-paused={computerActionsPaused}>
          <span className="panel__computer-thinking-indicator" aria-hidden="true">{computerIsThinking ? '●' : 'Ⅱ'}</span>
          {computerActionsPaused ? dictionary.game.computerPaused : dictionary.game.computerThinking.replace('{player}', computerActor.name)}
        </p>
      )}
      {/* On phones the speed is in the Settings menu; pause and skip are in the action bar. */}
      {hasComputerPlayer && !phone && (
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
      <div className="panel__navigation-actions" role="group" aria-label={language === 'pl' ? 'Dodatkowe akcje gry' : language === 'es' ? 'Acciones adicionales del juego' : 'Additional game actions'}>
        {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && (
          <button type="button" className="panel__navigation-trade" disabled={moving} onClick={(event) => { setMobileTab('game'); tradeCreateOpenerRef.current = event?.currentTarget ?? null; setTradeSheetOpen(true) }}>{dictionary.dialogs.proposeTrade}</button>
        )}
        {/* Stage 56: Restart lives in the header's Settings menu. */}
        {game.phase === 'gameOver' && (
          <button type="button" onClick={() => { setMobileTab('game'); onNewGame() }}>{dictionary.game.newGame}</button>
        )}
      </div>
      <div className="panel__game-summary" data-mobile-tab="game" id="mobile-game-panel" role="tabpanel" aria-labelledby="mobile-tab-game" tabIndex={0}>
      <p className="panel__turn" aria-label={interpolate(dictionary.accessibility.currentTurn, { player: game.players[game.current].name })}>
        <span className="token" style={{ background: game.players[game.current].color }} aria-hidden="true" />{' '}
        <strong>{interpolate(dictionary.game.currentTurn, { player: game.players[game.current].name })}</strong>
        {/* Stage 56: the dice are shown once, in the board centre (desktop) or the action bar (phones). */}
      </p>
      {game.roundLimit && game.phase !== 'gameOver' && (
        <p className="panel__round">{interpolate(ui.roundOf, { round: Math.min(game.round ?? 1, game.roundLimit), limit: game.roundLimit })}</p>
      )}
      <CashList game={game} language={language} />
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
        </div>
      )}
      {game.phase === 'gameOver' && (
        <section ref={gameOverDialogRef} className="panel__game-over contextual-decision mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="winner-heading" tabIndex={-1}>
          {phone && winnerIndex >= 0 && (
            <div className="game-over-hero" aria-hidden="true" style={{ '--player-color': game.players[winnerIndex].color } as CSSProperties}>
              {Array.from({ length: CONFETTI_COUNT }, (_, index) => <i key={index} style={{ '--i': index } as CSSProperties} />)}
              <svg className="game-over-hero__crown" viewBox="0 0 48 30" focusable="false"><path d="M4 27 1 6l12 9L24 1l11 14 12-9-3 21z" /></svg>
              <span className="game-over-hero__piece" data-player-number={winnerIndex + 1}><TokenFigure index={winnerIndex} /></span>
            </div>
          )}
          <h2 id="winner-heading">{dictionary.game.gameOver}</h2>
          <p className="panel__winner"><strong>{interpolate(dictionary.game.winner, { player: playerName(game.winnerId) })}</strong></p>
          {endedByRoundLimit && <p className="panel__round-limit-reached">{ui.roundLimitReached}</p>}
          <h3>{dictionary.game.finalStandings}</h3>
          <div className="panel__standings-scroll" role="region" aria-label={dictionary.accessibility.standings} tabIndex={0}>
            {/* Phones lay the rows out as cards; the roles keep them a table for screen readers. */}
            <table className="panel__standings" role="table">
              <caption>{dictionary.accessibility.standings}</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">#</th>
                  <th scope="col" role="columnheader">{dictionary.common.player}</th>
                  <th scope="col" role="columnheader">{dictionary.game.netWorth}</th>
                  <th scope="col" role="columnheader">{dictionary.common.cash}</th>
                  <th scope="col" role="columnheader">{dictionary.game.propertyValue}</th>
                  <th scope="col" role="columnheader">{dictionary.game.status}</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {finalStandings.map((standing, index) => (
                  <tr key={standing.playerId} role="row" className={standing.playerId === game.winnerId ? 'is-winner' : undefined}>
                    <td role="cell">{index + 1}{phone && standingToken(standing.playerId)}</td>
                    <th scope="row" role="rowheader">{standing.playerName}</th>
                    <td role="cell"><strong>{money(standing.netWorth, language)}</strong></td>
                    <td role="cell" data-label={dictionary.common.cash}>{money(standing.cash, language)}</td>
                    <td role="cell" data-label={dictionary.game.propertyValue}>{money(standing.propertyValue, language)}</td>
                    <td role="cell">{standing.bankrupt ? dictionary.game.bankrupt : standing.playerId === game.winnerId ? dictionary.game.winnerStatus : ui.stillInGame}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ShareResult game={game} language={language} phone={isTouchDevice()} />
          <NetWorthChart game={game} language={language} />
          <GameStatistics game={game} language={language} playerHeading={phone ? standingToken : undefined} />
          <button type="button" className="panel__new-game" onClick={onNewGame} data-dialog-initial-focus>{dictionary.game.newGame}</button>
        </section>
      )}
      {game.bankruptcySummary && !closedNotices.includes(game.bankruptcySummary) && (
        <section className="panel__debt panel__bankruptcy panel__notice" aria-labelledby="bankruptcy-summary-heading">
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
          {noticeClose(game.bankruptcySummary)}
        </section>
      )}
      {cardStop
        ? drawnCard(cardStop.card.deck, edition.decks[cardStop.card.deck][cardStop.card.cardId].text, cardStop.resume && <button type="button" className="panel__notice-close" onClick={cardStop.resume} data-dialog-initial-focus>{dictionary.common.continue}</button>, cardWaits)
        : game.lastCard && !closedNotices.includes(game.lastCard) && !sheetsWait && !(phone && lastDrawnCardId === readCardId) &&
          drawnCard(game.lastCard.deck, game.lastCard.text, noticeClose(game.lastCard))}
      {game.phase === 'jail' && !sheetsWait && !tradeSheetOpen && game.players[game.current]?.controller !== 'computer' && (
        <section ref={jailDialogRef} className="contextual-decision mobile-game-sheet panel__jail-dialog" role="dialog" aria-modal="true" aria-labelledby="jail-decision-heading" tabIndex={-1} data-game-sheet="jail">
          <h2 id="jail-decision-heading">{dictionary.game.jail}</h2>
          {phone && <span className="panel__jail-figure" aria-hidden="true"><SpaceIcon name="jail" /></span>}
          {phone ? (
            <div className="panel__jail-tries">
              <span className="panel__jail-dice" aria-hidden="true">
                {Array.from({ length: MAX_JAIL_ATTEMPTS }, (_, index) => (
                  <svg key={index} className={index < jailAttemptsLeft(game.players[game.current]) ? undefined : 'is-used'} viewBox="0 0 34 20" focusable="false">
                    <path d="M4 3h11v11H4zM19 6h11v11H19z" /><path className="panel__jail-pips" d="M6.500 5.500h2v2h-2zM10.500 9.500h2v2h-2zM21.500 8.500h2v2h-2zM25.500 12.500h2v2h-2z" />
                  </svg>
                ))}
              </span>
              <strong>{interpolate(ui.panel.jailTries, { remaining: jailAttemptsLeft(game.players[game.current]), total: MAX_JAIL_ATTEMPTS })}</strong>
              <p>{interpolate(ui.panel.jailRule, { bail: money(edition.economy.jailBail) })}</p>
            </div>
          ) : (
            <p>🔒 {interpolate(ui.panel.jailStatus, { bail: money(edition.economy.jailBail), remaining: jailAttemptsLeft(game.players[game.current]), total: MAX_JAIL_ATTEMPTS })}</p>
          )}
          <div className="panel__debt-actions">
            <button type="button" onClick={onPayBail} disabled={!canPayBail} data-dialog-initial-focus>{ui.panel.payBail} {money(edition.economy.jailBail)}</button>
            {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
            <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
          </div>
        </section>
      )}
      {game.phase === 'decision' && !sheetsWait && !tradeSheetOpen && game.players[game.current]?.controller !== 'computer' && (
        <section ref={purchaseDialogRef} className="contextual-decision mobile-game-sheet panel__purchase-decision" role="dialog" aria-modal="true" aria-labelledby="purchase-decision-heading" aria-describedby="purchase-decision-description purchase-pass-hint" tabIndex={-1} data-game-sheet="purchase">
          <h2 id="purchase-decision-heading">{ui.panel.buyProperty}</h2>
          <p id="purchase-decision-description" className={`panel__auction-property${purchaseSpace.type === 'property' ? ` space--group-${purchaseSpace.group}` : ''}`}>
            <span
              className={purchaseSpace.type === 'property' ? `panel__auction-band space--group-${purchaseSpace.group}` : 'panel__auction-band panel__auction-band--plain'}
              aria-hidden="true"
            />
            <strong className="panel__auction-property-name">{spaceName}</strong>
            <span className="panel__auction-price">{ui.panel.purchasePrice} {money(price, language)}</span>
          </p>
          <RentStrip game={game} index={game.players[game.current].position} language={language} />
          {phone && <GroupProgress game={game} index={game.players[game.current].position} language={language} />}
          {game.players[game.current].cash >= price && <p className="panel__purchase-cash">{ui.panel.cashAfterPurchase} <strong>{money(game.players[game.current].cash - price, language)}</strong></p>}
          <p id="purchase-pass-hint" className="panel__purchase-hint">{ui.panel.passHint}</p>
          <div className="panel__debt-actions">
            <button type="button" onClick={onBuy} disabled={!canBuy} data-dialog-initial-focus>{ui.panel.buyProperty}{phone && <small> {money(price)}</small>}</button>
            <button type="button" className="board-center-actions__secondary" onClick={onPass}>{ui.panel.pass}</button>
          </div>
        </section>
      )}
      {game.phase === 'auction' && !sheetsWait && auction && auctionProperty && (
        <section ref={auctionDialogRef} className="panel__auction mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="auction-heading" tabIndex={-1} data-game-sheet="auction" data-auction-kind={isBankAuction ? 'bankruptcy' : 'declined-property'}>
          <h2 id="auction-heading">{isBankAuction ? ui.panel.auctionTitleBankruptcy : ui.panel.auctionTitleProperty}</h2>
          {isBankAuction && (
            <p className="panel__auction-queue">
              {ui.panel.bankAuctionLabel} {game.bankAuctionQueue?.propertyIndices.length === 0 ? ui.panel.finalProperty : ui.panel.moreAuctionProperties}
              {game.bankAuctionQueue && game.bankAuctionQueue.propertyIndices.length > 0 &&
                ` (${game.bankAuctionQueue.propertyIndices.length} ${ui.panel.remaining})`}
            </p>
          )}
          <p className={`panel__auction-property${auctionProperty.type === 'property' ? ` space--group-${auctionProperty.group}` : ''}`}>
            <span
              className={auctionProperty.type === 'property' ? `panel__auction-band space--group-${auctionProperty.group}` : 'panel__auction-band panel__auction-band--plain'}
              aria-hidden="true"
            />
            <strong className="panel__auction-property-name">{auctionProperty.name}</strong>
            {'price' in auctionProperty && <span className="panel__auction-price">{ui.panel.listedPrice} {money(priceFor(auction.propertyIndex))}</span>}
          </p>
          {auctionPropertyMortgaged && (
            <p className="panel__auction-mortgage">{interpolate(ui.panel.mortgageRetained, { amount: money(auctionMortgageInterest) })}</p>
          )}
          <RentStrip game={game} index={auction.propertyIndex} language={language} />
          {phone && <GroupProgress game={game} index={auction.propertyIndex} language={language} />}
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
                <div className="panel__auction-raises" role="group" aria-label={ui.panel.quickRaise}>
                  {AUCTION_RAISES.map((raise, index) => (
                    <button
                      key={raise}
                      type="button"
                      onClick={() => onAuctionBid(auctionBidder.id, auction.currentBid + raise)}
                      disabled={computerBids || auction.currentBid + raise > auctionBidder.cash}
                      // Focusing the amount would open the on-screen keyboard over the auction.
                      data-dialog-initial-focus={index === 0 && phone ? true : undefined}
                    >
                      <strong>+{money(raise)}</strong> <small>{money(auction.currentBid + raise)}</small>
                    </button>
                  ))}
                </div>
                <label htmlFor="auction-bid">{interpolate(ui.panel.offerRange, { minimum: money(auction.currentBid + 1), maximum: money(auctionBidder.cash) })}</label>
                <input id="auction-bid" name="bid" type="number" data-dialog-initial-focus={phone ? undefined : true} disabled={computerBids} inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={computerBids || !Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  {ui.panel.raiseOffer}
                </button>
                <button type="button" className="panel__auction-drop" disabled={computerBids} onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  {ui.panel.dropOut}
                </button>
              </form>
              <p className="panel__auction-hint">{computerBids
                ? interpolate(dictionary.game.computerThinking, { player: auctionBidder.name })
                : phone ? interpolate(ui.panel.biddingNow, { player: auctionBidder.name })
                : interpolate(sharedDevice ? ui.panel.passDeviceTo : ui.panel.yourBid, { player: auctionBidder.name })}</p>
            </>
          ) : (
            <p>{ui.panel.auctionNoActions}</p>
          )}
          <section className="panel__auction-participants" aria-labelledby="auction-participants-heading">
            <h3 id="auction-participants-heading">{ui.panel.participantsStatus}</h3>
            {/* CSS sizes the cash so that the longest amount fits its card. */}
            <ol style={{ '--cash-longest': Math.max(...game.players.map((player) => money(player.cash, language).length)) } as CSSProperties}>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                const number = game.players.indexOf(participantPlayer) + 1
                return <li key={participant.playerId} style={{ '--player-color': participantPlayer.color } as CSSProperties} aria-current={participant.playerId === auction.currentBidderId ? 'step' : undefined} data-status={participant.status === 'dropped' ? 'dropped' : participant.playerId === auction.highestBidderId ? 'leading' : 'active'}>
                  {phone ? (
                    <>
                      <span className="panel__auction-token" data-player-number={number} aria-hidden="true"><TokenFigure index={number - 1} /></span>
                      <span className="panel__auction-name">{participantPlayer.name}</span>
                      <span className="panel__auction-cash">{money(participantPlayer.cash, language)}</span>
                    </>
                  ) : (
                    <span><span className="panel__auction-dot" style={{ background: participantPlayer.color }} aria-hidden="true" />{participantPlayer.name} — {money(participantPlayer.cash, language)}</span>
                  )}
                  <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
                </li>
              })}
            </ol>
          </section>
        </section>
      )}
      {game.phase === 'debt' && !sheetsWait && game.debt && (
        <section ref={debtDialogRef} className="panel__debt mobile-game-sheet" role={debtSheetOpen ? "dialog" : "region"} aria-modal={debtSheetOpen ? true : undefined} aria-labelledby="debt-heading" tabIndex={-1} data-game-sheet="debt" data-sheet-open={debtSheetOpen} data-single-payment={paymentQueue.length === 1}>
          <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
          {phone && <MoneyTransfer game={game} move={{ from: game.debt.debtorId, to: game.debt.creditorId, amount: game.debt.amount }} amount={money(game.debt.amount)} />}
          <div className="panel__next-action">
            <p><strong>{ui.panel.nextPlayerAction}</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> {ui.panel.resolvePayment}
            </p>
          </div>
          <p className="panel__debt-context"><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} {ui.panel.resumesAfterQueue}</p>
          <p><strong>{ui.panel.debtor}</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> {money(game.debt.amount, language)}</p>
          <button type="button" className="panel__debt-manage" onClick={() => { setHiddenDebtKey(debtKey); selectTab('properties') }} data-dialog-initial-focus>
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
        const recipientIndex = game.players.findIndex((candidate) => candidate.id === trade.recipientId)
        // Phones: the cash and the deeds that change hands, as they look elsewhere in the game.
        const drawAssets = (assets: TradeAssets) => (
          <ul className="trade-assets">
            {assets.cash > 0 && <li className="trade-assets__cash"><span className="sr-only">{ui.panel.tradeCash} </span>{money(assets.cash, language)}</li>}
            {assets.properties.map((index) => {
              const property = board[index]
              return <li key={index} className={`trade-assets__deed${property?.type === 'property' ? ` space--group-${property.group}` : ''}`}>{property?.name ?? dictionary.common.unknownProperty}{game.mortgaged.includes(index) && <small> ({ui.panel.mortgaged})</small>}</li>
            })}
            {assets.jailFreeCards.map((deck) => <li key={deck} className={`trade-assets__deed trade-assets__deed--${deck}`}>{interpolate(ui.panel.jailCard, { deck: deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest })}</li>)}
            {assets.cash === 0 && assets.properties.length === 0 && assets.jailFreeCards.length === 0 && <li>{dictionary.common.none}</li>}
          </ul>
        )
        const listAssets = (assets: TradeAssets) => (
          <ul>
            <li>{ui.panel.tradeCash} {money(assets.cash, language)}</li>
            <li>{ui.panel.tradeProperties} {assets.properties.length ? assets.properties.map((index) => (board[index]?.name ?? dictionary.common.unknownProperty) + (game.mortgaged.includes(index) ? ` (${ui.panel.mortgaged})` : '')).join(', ') : dictionary.common.none}</li>
            <li>{ui.panel.tradeJailCards} {assets.jailFreeCards.length ? assets.jailFreeCards.map((deck) => deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest).join(', ') : dictionary.common.none}</li>
          </ul>
        )
        const describeAssets = phone ? drawAssets : listAssets
        return (
          <section ref={tradeDialogRef} className="panel__trade panel__trade-handover mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" aria-describedby={computerTradeRecipient ? undefined : 'trade-handover-instructions'} tabIndex={-1} data-game-sheet="trade-confirmation" data-revealed={tradeRevealed}>
            <h2 id="trade-handover-heading">{computerTradeRecipient || !sharedDevice || (phone && tradeRevealed) ? ui.panel.tradeOffer : ui.panel.tradeOfferPass}</h2>
            {!tradeRevealed ? (
              <div className="panel__trade-handover-gate" data-trade-private="true">
                {phone && recipient && (
                  <span className="panel__trade-handover-piece" style={{ background: recipient.color }} data-player-number={recipientIndex + 1} aria-hidden="true"><TokenFigure index={recipientIndex} /></span>
                )}
                <p id="trade-handover-instructions" className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipient}</strong>.</p>
                <p>{ui.panel.reviewTrade}</p>
                <button type="button" className="panel__trade-reveal" onClick={() => setRevealedTrade(trade)} data-dialog-initial-focus>
                  {recipient?.name ?? ui.panel.recipient} — {dictionary.common.continue}
                </button>
              </div>
            ) : (
              <>
            {/* Nobody has to review what a computer answers. */}
            {!computerTradeRecipient && <p id="trade-handover-instructions" className="panel__trade-hint">{ui.panel.reviewTrade}</p>}
            <div className="panel__trade-sides">
              <section><h3>{proposer?.name ?? ui.panel.proposer} {ui.panel.gives}</h3>{describeAssets(trade.offer)}</section>
              <section><h3>{recipient?.name ?? ui.panel.recipientLabel} {ui.panel.gives}</h3>{describeAssets(trade.request)}</section>
            </div>
            <TradeOutcome game={game} language={language} proposerId={trade.proposerId} recipientId={trade.recipientId} offer={trade.offer} request={trade.request} />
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
      {['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && !phone && (
        <button type="button" className="panel__trade-launch" disabled={moving} onClick={(event) => { setMobileTab('game'); tradeCreateOpenerRef.current = event.currentTarget; setTradeSheetOpen(true) }}>{dictionary.dialogs.proposeTrade}</button>
      )}
      {tradeSheetOpen && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && tradeProposer && (
        <TradeProposalForm
          game={game}
          language={language}
          proposerId={tradeProposer.id}
          wantedProperty={wantedProperty}
          sectionRef={tradeCreateDialogRef}
          onClose={() => setTradeSheetOpen(false)}
          onSubmit={(recipientId, offer, request) => {
            onProposeTrade?.(recipientId, offer, request)
            setTradeSheetOpen(false)
          }}
        />
      )}
      <div ref={actionBarRef} tabIndex={-1} className={`mobile-action-bar${computerActs ? ' mobile-action-bar--computer' : ''}`} role="region" aria-label={ui.panel.availableActions}>
        <div className="mobile-action-bar__status">
          <span className="token" style={{ background: actionPlayer?.color }} data-player-number={game.players.findIndex((player) => player.id === actionPlayer?.id) + 1} aria-hidden="true">
            <TokenFigure index={game.players.findIndex((player) => player.id === actionPlayer?.id)} />
          </span>
          <strong>{computerActs && !computerActionsPaused
            ? interpolate(dictionary.game.computerThinking, { player: actionPlayer?.name ?? '' })
            : actionPlayer?.name}</strong>
        </div>
        <div className="mobile-action-bar__actions" role="group" aria-label={ui.panel.availableActions}>
          {/* The speed is set in the Game tab; here are only the controls needed during the turn. */}
          {computerActs && (
            <>
              <button type="button" className="mobile-action-bar__secondary mobile-action-bar__pause" aria-pressed={computerActionsPaused} onClick={onToggleComputerActionsPaused}
                aria-label={computerActionsPaused ? dictionary.game.resumeComputer : dictionary.game.pauseComputer}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  {computerActionsPaused ? <path d="M7 4v16l13-8z" /> : <path d="M6 4h4v16H6zM14 4h4v16h-4z" />}
                </svg>
              </button>
              {canSkipToHumanTurn && <button type="button" className="mobile-action-bar__secondary" onClick={onSkipToHumanTurn}>{dictionary.game.skipToHuman}</button>}
            </>
          )}
          {!computerActs && game.phase === 'roll' && <button type="button" onClick={onRoll} aria-disabled={moving || undefined}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>}
          {!computerActs && game.phase === 'endTurn' && <button type="button" className={turnEndsItself ? 'is-ending' : undefined} onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
          {!computerActs && game.phase === 'debt' && game.debt && <>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt}>{interpolate(ui.panel.settleDebt, { amount: money(game.debt.amount) })}</button>
            {!canPayDebt && <button type="button" className="mobile-action-bar__secondary" onClick={(event) => {
              // The question is in the debt sheet, which is hidden while the player looks at the properties.
              setHiddenDebtKey(null)
              bankruptcyOpenerRef.current = event.currentTarget
              setConfirmBankruptcy(true)
            }}>{ui.panel.declareBankruptcy}</button>}
          </>}
          {phone && !computerActs && ['roll', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && (
            <button type="button" className="mobile-action-bar__secondary mobile-action-bar__trade" disabled={moving} aria-label={dictionary.dialogs.proposeTrade} title={dictionary.dialogs.proposeTrade}
              onClick={(event) => { setMobileTab('game'); tradeCreateOpenerRef.current = event.currentTarget; setTradeSheetOpen(true) }}><TabIcon name="trade" /></button>
          )}
          {game.phase === 'trade' && tradeRevealed && !computerTradeRecipient && <>
            <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
            <button type="button" className="panel__trade-reject mobile-action-bar__secondary" onClick={() => onRejectTrade?.()}>{dictionary.dialogs.rejectTrade}</button>
          </>}
        </div>
      </div>
      <div className="panel__actions" role="group" aria-label={ui.panel.availableActions}>
        {!computerActs && game.phase === 'roll' && (
          <button type="button" onClick={onRoll}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>
        )}
        {!computerActs && game.phase === 'endTurn' && <button type="button" onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" data-mobile-tab="properties" id="mobile-properties-panel" role="tabpanel" aria-labelledby="mobile-tab-properties" tabIndex={0}>
          <h2 id="manage-properties-heading">
            {phone ? (
              <>
                <span className="sr-only">{interpolate(ui.panel.manageProperties, { player: propertyManager.name })}</span>
                <span className="panel__properties-owner" aria-hidden="true">
                  <span className="token" style={{ background: propertyManager.color }}><TokenFigure index={game.players.indexOf(propertyManager)} /></span>
                  <span>{propertyManager.name}</span>
                </span>
              </>
            ) : interpolate(ui.panel.manageProperties, { player: propertyManager.name })}
          </h2>
          <div className="panel__bank-supply">
            {phone && <span aria-hidden="true">{ui.panel.bank}</span>}
            {([['house', ui.panel.bankHouseSupply, availableHouseSupply(game), MAX_HOUSES], ['hotel', ui.panel.bankHotelSupply, availableHotelSupply(game), MAX_HOTELS]] as const).map(([kind, text, available, total]) => (
              <p key={kind}>
                {phone && <span aria-hidden="true"><BuildingIcon kind={kind} /> {available}</span>}
                <span className={phone ? 'sr-only' : undefined}>{interpolate(text, { available, total })}</span>
              </p>
            ))}
          </div>
          {manageableProperties.length === 0 ? (
            <p>{ui.panel.noProperties}</p>
          ) : (
            <div className="panel__property-groups">
              {propertyGroups.map((group) => {
                const groupMove = group.type === 'property' && onBuildGroup && !moving ? getGroupMove(game, group.indexes[0], language) : null
                return (
                <section
                  key={group.key}
                  className={`panel__property-group panel__property-group--${group.type}`}
                  data-property-group={group.key}
                  aria-label={group.type === 'property'
                    ? ui.colourGroups[group.key as PropertyGroup]
                    : group.type === 'railroad' ? dictionary.property.railroadCount : dictionary.property.utilityCount}
                >
                  {group.type === 'property' && (
                    <div className="panel__property-group-header">
                    <h3 className="panel__property-group-title">
                      {ui.colourGroups[group.key as PropertyGroup]}{' '}
                      <span className="panel__property-group-count">
                        {group.indexes.length}/{board.filter((space) => space.type === 'property' && space.group === group.key).length}
                      </span>
                    </h3>
                    {groupMove && (
                      <button type="button" className="panel__build-group" onClick={() => { if (isSteady('build-group')) onBuildGroup?.(group.indexes[0]) }}>
                        <span className="sr-only">{ui.colourGroups[group.key as PropertyGroup]}: </span>{groupMove.label}
                      </button>
                    )}
                    </div>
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
                const canBuildHouse = !moving && space.type === 'property' && isOwnTurnBuildPhase &&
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
                const canBuildHotel = !moving && space.type === 'property' && isOwnTurnBuildPhase &&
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
                const canMortgage = !moving && mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = !moving && game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCostFor(index)
                const canUnmortgage = !moving && !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                const developmentStatus = space.type === 'property'
                  ? development === 'hotel'
                    ? ui.panel.hotel
                    : interpolate(ui.panel.housesOf, { count: development })
                  : null
                const notMortgagedStatus = ui.panel.notMortgaged || (language === 'pl' ? 'Bez hipoteki' : language === 'es' ? 'Sin hipoteca' : 'Not mortgaged')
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
                        <span className="panel__property-status">
                          <span className="panel__property-status-plain">{ui.panel.status} {!mortgaged && notMortgagedStatus}{!mortgaged && developmentStatus && ' · '}</span>
                          {mortgaged ? ui.panel.mortgaged : developmentStatus}
                          {phone && !mortgaged && space.type === 'property' && (
                            <span className="panel__property-houses" aria-hidden="true">
                              {development === 'hotel'
                                ? <BuildingIcon kind="hotel" />
                                : Array.from({ length: 4 }, (_, house) => <span key={house} className={house < development ? 'is-built' : undefined}><BuildingIcon kind="house" /></span>)}
                            </span>
                          )}
                        </span>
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
                          <button type="button" onClick={() => { if (isSteady('unmortgage')) onUnmortgage(index) }} disabled={!canUnmortgage}
                            title={canUnmortgage ? undefined : !debtActionAllowed ? ui.panel.unmortgageDebt : ui.panel.notEnoughCashUnmortgage}>
                            {interpolate(ui.panel.unmortgageAction, { amount: money(releaseCost, language) })}
                          </button>
                        ) : (
                          <button type="button" onClick={() => { if (isSteady('mortgage')) onMortgage(index) }} disabled={!canMortgage}>{`${ui.panel.mortgage} — ${money(mortgageValueFor(index))}`}</button>
                        )}
                      </div>
                    </article>
                  </li>
                )
                    })}
                  </ul>
                </section>
                )
              })}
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
            <li key={p.id} className={[playerIndex === game.current ? 'is-current' : '', p.bankrupt ? 'is-bankrupt' : ''].filter(Boolean).join(' ') || undefined} aria-current={playerIndex === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={interpolate(ui.panel.playerToken, { player: p.name, number: playerIndex + 1 }) + (p.controller === 'computer' ? `, ${ui.computerPlayer}, ${p.difficulty === 'easy' ? ui.difficultyEasy : p.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal}` : '')} data-player-number={playerIndex + 1}><TokenFigure index={playerIndex} /></span>{' '}
              <strong>{p.name}</strong>{p.controller === 'computer' && <span className="panel__computer-label"> <span aria-hidden="true">🤖</span> ({ui.computerPlayer} · {p.difficulty === 'easy' ? ui.difficultyEasy : p.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal})</span>}{phone ? <span className="panel__player-cash"><span className="sr-only"> — </span>{money(p.cash, language)}</span> : <> — {money(p.cash, language)}</>}{p.bankrupt && <span className="panel__badge panel__badge--bankrupt"> {ui.panel.bankrupt}</span>}
              {p.inJail && (
                <span className="panel__badge panel__badge--jail">
                  <span aria-hidden="true">🔒 </span>{jailStatusText(jailAttemptsLeft(p))}
                </span>
              )}
              {!(game.phase === 'trade' && game.trade && !tradeRevealed) && p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__badge panel__badge--debt"> {interpolate(ui.panel.owesQueued, { amount: money(owed, language) })}</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__badge panel__badge--debt"> {ui.panel.mustActNow}</span>}
              {!p.bankrupt && (
                <div className="panel__net-worth">{dictionary.game.netWorth}: <strong>{money(calculateNetWorth(game, p.id), language)}</strong></div>
              )}
              {game.phase === 'trade' && game.trade && !tradeRevealed ? (
                <div className="panel__owned">{ui.panel.reviewTrade}</div>
              ) : owned.length === 0 ? (
                <div className="panel__owned">{ui.panel.noProperties}</div>
              ) : (
                <div className="panel__owned">
                  {groupOwned(owned).map((group) => (
                    <ul key={group.key} className="panel__owned-group" data-group={group.key}>
                      {group.indexes.map((index) => {
                        const space = board[index]
                        const building = game.buildings[index]
                        const mortgaged = game.mortgaged.includes(index)
                        return (
                          <li key={index} className={`panel__owned-chip${mortgaged ? ' is-mortgaged' : ''}`}>
                            <span className={space?.type === 'property' ? `panel__owned-swatch space--group-${space.group}` : 'panel__owned-swatch panel__owned-swatch--plain'} aria-hidden="true" />
                            <span className="panel__owned-name">{phone && space ? hyphenateSpaceName(space.name) : space?.name}</span>
                            {mortgaged && <span className="panel__owned-marker panel__owned-marker--mortgage">{ui.panel.mortgagedShort}</span>}
                            {phone && building ? (
                              <span className="panel__owned-buildings" aria-hidden="true">
                                {building === 'hotel' ? <BuildingIcon kind="hotel" /> : Array.from({ length: building }, (_, house) => <BuildingIcon key={house} kind="house" />)}
                              </span>
                            ) : null}
                            {building === 'hotel'
                              ? <span className="panel__owned-marker">{ui.panel.hotelsShort}</span>
                              : typeof building === 'number' && building > 0
                                ? <span className="panel__owned-marker">{building === 1 ? ui.panel.houseShort : interpolate(ui.panel.housesShort, { count: building })}</span>
                                : null}
                          </li>
                        )
                      })}
                    </ul>
                  ))}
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