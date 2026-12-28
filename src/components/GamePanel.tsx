import { useEffect, useRef, useState, type ReactNode } from 'react'
import BackToClose from './BackToClose'
import { useKeepFocus } from './useKeepFocus'
import { useInputInView } from './useInputInView'
import type { CardStop } from './movements'
import GameLog from './GameLog'
import { SpaceIcon } from './SpaceIcon'
import TabIcon from './TabIcon'
import { Piece } from './TokenFigure'
import TradeProposalForm from './TradeProposalForm'
import { AUTO_END_TURN_DELAY_MS } from './autoEndTurn'
import type { PlayerChange } from '../game/change-player'
import { calculateNetWorth, getCounterTable, getDecisionCost, getLeader, missingMoney } from '../game/rules'
import { isLastRound } from '../game/finish-now'
import { finishNowTexts } from '../i18n/finishNow'
import { peopleOutTexts } from '../i18n/peopleOut'
import { raiseMoneyTexts } from '../i18n/raiseMoney'
import { undoTexts } from '../i18n/undo'
import { playersAfterActiveInTurnOrder, type Debt, type DeckName, type GameState, type TradeAssets } from '../game/state'
import type { ComputerTradeProposal } from '../game/ai/trade-proposal'
import type { ComputerTurnSpeed } from '../game/ai/turn-preferences'
import { getComputerActorId } from '../game/ai/driver'
import { hasPeopleLeft } from '../game/ai/skip-to-human'
import type { Language } from '../i18n/types'
import { getCardTotal } from './cardTotal'
import { getCardText } from '../i18n/cardText'
import { interpolate } from '../i18n/ui'
import AuctionSheet from './AuctionSheet'
import BankruptcyNotice from './BankruptcyNotice'
import DebtSheet from './DebtSheet'
import GameOverSheet from './GameOverSheet'
import JailSheet from './JailSheet'
import PlayersTab from './PlayersTab'
import PropertiesTab from './PropertiesTab'
import type { ChangeGame } from './propertyMoves'
import PurchaseSheet from './PurchaseSheet'
import TradeSheet from './TradeSheet'
import { getGameView } from './gameView'

/** A tap this soon after the last undo was meant for the undo button; the same after a sheet has changed under the finger. */
const SETTLE_MS = 500

export type TradeRequest = { index: number; proposal?: Pick<ComputerTradeProposal, 'recipientId' | 'offer' | 'request'> }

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
  onAuctionLimit?: (playerId: number, limit: number) => void
  onAuctionDropOut: (playerId: number) => void
  onEndTurn: () => void
  onMortgage: (index: number) => void
  onUnmortgage: (index: number) => void
  onBuildHouse: (index: number) => void
  onBuildHotel: (index: number) => void
  /** One building on every street of a colour, or the sale of them all. */
  onChangeGroup?: ChangeGame
  onSellBuilding: (index: number) => void
  onProposeTrade?: (recipientId: number, offer: TradeAssets, request: TradeAssets) => void
  onAcceptTrade?: () => void
  onRejectTrade?: () => void
  onCounterTrade?: (offer: TradeAssets, request: TradeAssets) => void
  onNewGame: () => void
  onRestart: () => void
  /** Leaves this game among the unfinished ones and opens the form for a new one. */
  onKeepForLater?: () => void
  /** Changes when another game takes the place of this one: a question about the old one is over. */
  openedGames?: number
  /** Beginners see what a hard computer would do. */
  hints?: boolean
  /** Takes back what the person has just bought, built, sold or mortgaged; left out when there is nothing. */
  onUndo?: () => void
  /** Asks a computer to add this much to the trade it proposed. */
  onHaggle?: (more: number) => void
  onChangePlayer?: (playerId: number, change: PlayerChange) => void
  /** The computers wait while the form for a player is open. */
  onChangingPlayer?: (open: boolean) => void
  /** A piece is on its way: the next roll has to wait for it. */
  moving?: boolean
  /** Increments when Restart is chosen in the header's Settings menu (Stage 56). */
  restartRequest?: number
  /** The same for the end of the game before it is over by itself. */
  finishRequest?: number
  onFinishNow?: () => void
  /** The round being played becomes the last one. */
  onFinishAfterRound?: () => void
  /** A new object opens the trade form with that property of another player, or a whole proposal, already chosen. */
  tradeRequest?: TradeRequest | null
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
  moving = false,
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
  onAuctionLimit,
  onAuctionDropOut,
  onEndTurn,
  onMortgage,
  onUnmortgage,
  onBuildHouse,
  onBuildHotel,
  onChangeGroup,
  onSellBuilding,
  onProposeTrade,
  onAcceptTrade,
  onRejectTrade,
  onCounterTrade,
  onNewGame,
  onRestart,
  onKeepForLater,
  openedGames,
  hints = false,
  onHaggle,
  onUndo,
  onChangePlayer,
  onChangingPlayer,
  restartRequest = 0,
  finishRequest = 0,
  onFinishNow,
  onFinishAfterRound,
  tradeRequest = null,
  cardStop = null,
  readCardId = 0,
  autoEndTurn = false,
}: GamePanelProps) {
  const { edition, money, ui, dictionary } = getGameView(game, language)
  const computerActorId = getComputerActorId(game)
  const computerActor = game.players.find((player) => player.id === computerActorId)
  const computerActs = Boolean(computerActor && !computerActor.bankrupt && computerActor.controller === 'computer')
  // The decision sheets lie over the table; they leave it free while a piece moves or its card is read.
  const sheetsWait = moving
  const [confirmBankruptcy, setConfirmBankruptcy] = useState(false)
  const [mobileTab, setMobileTab] = useState<'game' | 'players' | 'properties' | 'log'>('game')
  const [tradeSheetOpen, setTradeSheetOpen] = useState(false)
  // A drawn card and a bankruptcy summary lie over the board; each stays closed, also when both are there.
  const [closedNotices, setClosedNotices] = useState<readonly object[]>([])
  const peopleOut = !hasPeopleLeft(game)
  function noticeClose(notice: object, label = dictionary.common.continue) {
    return <button type="button" className="panel__notice-close" onClick={() => setClosedNotices((closed) => [...closed, notice])}>{label}</button>
  }
  const cardDialogRef = useRef<HTMLDivElement>(null)
  // The game goes on only when this person has read the card.
  const cardWaits = Boolean(cardStop?.resume)
  const lastDrawnCardId = game.events?.findLast((event) => event.type === 'cardDrawn')?.id
  const cardTotal = getCardTotal(game)
  const drawnCard = (deck: DeckName, text: string, close: ReactNode, waits = false) => (
    <div className={`card-draw card-draw--${deck} panel__notice`} {...(waits && { ref: cardDialogRef, role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'waiting-card-deck', 'aria-describedby': 'waiting-card-text', tabIndex: -1 })}>
      <span className="card-draw__figure" aria-hidden="true"><SpaceIcon name={deck === 'chance' ? 'chance' : 'community'} /></span>
      <strong className="card-draw__deck" id={waits ? 'waiting-card-deck' : undefined}>{deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}</strong>
      <p className="card-draw__text" id={waits ? 'waiting-card-text' : undefined}>{getCardText(edition, deck, edition.decks[deck].findIndex((card) => card.text === text), language) || text}</p>
      {/* A card that waits sends the piece on; the sum belongs to the one drawn last. */}
      {!waits && cardTotal !== null && <p className="card-draw__total">{interpolate(cardTotal === 0 ? ui.panel.cardNothingToPay : ui.panel.cardTotal, { amount: money(cardTotal) })}</p>}
      {close}
    </div>
  )
  // The debt dialog shows on every tab. Its Properties button sets this key to hide that one debt
  // while the player mortgages or sells; the Game tab or a different debt shows the dialog again.
  const [hiddenSheetKey, setHiddenSheetKey] = useState<string | null>(null)
  const debtKey = game.phase === 'debt' && game.debt
    ? `${game.debt.debtorId}:${game.debt.creditorId}:${game.debt.amount}`
    : null
  // Once the debt is settled, forget the hidden one so a later identical debt opens again.
  if (debtKey === null && getDecisionCost(game) === null && hiddenSheetKey !== null) setHiddenSheetKey(null)
  // The same for a purchase or bail that a person raises money for.
  const missing = missingMoney(game)
  const decisionKey = getDecisionCost(game) === null ? null : `${game.phase}:${game.current}`
  const decisionOpen = decisionKey !== hiddenSheetKey
  const debtSheetOpen = debtKey !== null && debtKey !== hiddenSheetKey && !tradeSheetOpen && !sheetsWait
  const selectTab = (tab: 'game' | 'players' | 'properties' | 'log') => {
    if (tab === 'game') setHiddenSheetKey(null)
    setMobileTab(tab)
  }
  const raiseMoney = () => {
    setHiddenSheetKey(decisionKey)
    setMobileTab('properties')
    // The sheet goes away with its button; the properties are where the player goes on.
    requestAnimationFrame(() => document.getElementById('mobile-properties-panel')?.focus({ preventScroll: true }))
  }
  // With the last move taken back its button goes away, and End turn or Pass may take its place under the finger.
  const undoneAt = useRef(-Infinity)
  // Raising money with one tap, or a limit in an auction, changes the sheet at once: a payment, a roll or a higher sum may
  // stand where the button was. A double tap must not take that as well.
  const sheetChangedAt = useRef(-Infinity)
  const changeFromSheet = onChangeGroup && ((change: (game: GameState) => GameState) => {
    sheetChangedAt.current = performance.now()
    onChangeGroup(change)
  })
  const undo = onUndo && (() => {
    undoneAt.current = performance.now()
    onUndo()
  })
  const [revealedTrade, setRevealedTrade] = useState<GameState['trade']>(null)
  const tradeRecipientPlayer = game.trade ? game.players.find((player) => player.id === game.trade?.recipientId) : undefined
  const computerTradeRecipient = tradeRecipientPlayer?.controller === 'computer'
  // Handing the device over makes sense only when at least two people play on it.
  const sharedDevice = game.players.filter((player) => player.controller !== 'computer' && !player.bankrupt).length > 1
  const privateTradePending = game.phase === 'trade' && Boolean(game.trade) && revealedTrade !== game.trade && !game.trade?.answer && !computerTradeRecipient && sharedDevice
  const visibleEvents = privateTradePending
    ? game.events?.filter((event) => !(event.type === 'trade' && event.action === 'proposed' &&
      event.proposerId === game.trade?.proposerId && event.recipientId === game.trade?.recipientId))
    : game.events
  const [confirmRestart, setConfirmRestart] = useState<boolean | 'finish'>(false)
  const restartOpenerRef = useRef<HTMLElement | null>(null)
  const restartDialogRef = useRef<HTMLElement>(null)
  const bankruptcyOpenerRef = useRef<HTMLElement | null>(null)
  const bankruptcyDialogRef = useRef<HTMLDivElement>(null)
  const askAboutBankruptcy = (opener: HTMLElement | null) => {
    if (opener) bankruptcyOpenerRef.current = opener
    setConfirmBankruptcy(opener !== null)
  }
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
  const tradeRevealed = Boolean(game.trade && (revealedTrade === game.trade || game.trade.answer || computerTradeRecipient || !sharedDevice))
  // The form for a counter-offer lies over the offer it answers, and goes away with it.
  const [counteredTrade, setCounteredTrade] = useState<GameState['trade']>()
  const counterTable = counteredTrade && counteredTrade === game.trade ? getCounterTable(game) : null
  const counterOpen = counterTable !== null
  useEffect(() => {
    const dialog = confirmRestart ? restartDialogRef.current
      : cardWaits ? cardDialogRef.current
      : confirmBankruptcy ? bankruptcyDialogRef.current
        : game.phase === 'trade' && game.trade ? (counterOpen ? tradeCreateDialogRef.current : tradeDialogRef.current)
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
      else if (counterOpen) setCounteredTrade(undefined)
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
    // A window on top, such as the form for a player, has the keyboard to itself.
    const isCovered = () => document.querySelector('dialog[open]') !== null
    function handleFocusIn(event: FocusEvent) {
      if (isCovered()) return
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
      if (isCovered()) return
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
  }, [confirmRestart, confirmBankruptcy, tradeSheetOpen, game.phase, game.trade, tradeRevealed, computerTradeRecipient, mobileTab, debtSheetOpen, decisionOpen, counterOpen, sheetsWait, cardWaits, onRejectTrade])
  useEffect(() => {
    if (game.phase !== 'trade' || !tradeRevealed || computerTradeRecipient) return
    tradeAcceptRef.current?.focus({ preventScroll: true })
    // The screen that hands the device over may have been scrolled to its button.
    // The answer to a wish for more is scrolled to instead.
    if (tradeDialogRef.current && !game.trade?.answer) tradeDialogRef.current.scrollTop = 0
  }, [game.phase, game.trade, tradeRevealed, computerTradeRecipient])
  // Without an answer the form gives the keyboard back to the button that opened it, not to Reject.
  const counterWasOpen = useRef(false)
  useEffect(() => {
    if (counterWasOpen.current && !counterOpen) tradeDialogRef.current?.querySelector<HTMLElement>('.panel__trade-counter')?.focus()
    counterWasOpen.current = counterOpen
  }, [counterOpen])
  useKeepFocus(panelRef, actionBarRef)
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
  const handledFinishRequest = useRef(finishRequest)
  useEffect(() => {
    if (handledFinishRequest.current == null) handledFinishRequest.current = finishRequest
    if (finishRequest === handledFinishRequest.current) return
    handledFinishRequest.current = finishRequest
    setMobileTab('game')
    restartOpenerRef.current = document.querySelector<HTMLElement>('.header__settings-button')
    setConfirmRestart('finish')
  }, [finishRequest])
  // Another window opened a different game: the question was about the one that is gone.
  useEffect(() => { setConfirmRestart(false) }, [openedGames])
  // A trade asked for on the board opens the form with the wanted property chosen.
  const handledTradeRequest = useRef(tradeRequest)
  const [wantedTrade, setWantedTrade] = useState<TradeRequest | null>(null)
  useEffect(() => {
    if (!tradeRequest || tradeRequest === handledTradeRequest.current) return
    handledTradeRequest.current = tradeRequest
    // A decision that waits while the player raises money for it is there again when the form closes.
    setHiddenSheetKey(null)
    setMobileTab('game')
    tradeCreateOpenerRef.current = document.querySelectorAll<HTMLElement>('.board .space')[tradeRequest.index]?.querySelector<HTMLElement>('.space__details-trigger') ?? null
    setWantedTrade(tradeRequest)
    setTradeSheetOpen(true)
  }, [tradeRequest])
  useEffect(() => { if (!tradeSheetOpen) setWantedTrade(null) }, [tradeSheetOpen])
  // Automatic end of turn: any touch or key keeps the turn until the player ends it.
  const [turnKept, setTurnKept] = useState(false)
  if (turnKept && game.phase !== 'endTurn') setTurnKept(false)
  // A game that ends behind the question answers it; the result needs the focus and the back gesture.
  if (confirmRestart && game.phase === 'gameOver') setConfirmRestart(false)
  const turnEndsItself = autoEndTurn && !turnKept && game.phase === 'endTurn' && !computerActs &&
    mobileTab === 'game' && !tradeSheetOpen && !confirmRestart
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
  const paymentQueue: Debt[] = game.debt
    ? [game.debt, ...game.pendingPayments]
    : []
  const tradeProposer = game.phase === 'debt'
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : game.players[game.current]
  const canHumanProposeTrade = tradeProposer?.controller === 'human'
  // While a computer plays, the tab shows the properties of the person whose turn comes next, not those of the
  // computer; nobody can build or mortgage for it.
  const propertyManager = tradeProposer?.controller !== 'computer' ? tradeProposer
    : playersAfterActiveInTurnOrder(game.players, game.players.indexOf(tradeProposer))
      .find((player) => player.controller !== 'computer') ?? tradeProposer
  // The player whose decision the game waits for.
  const actionPlayer = game.phase === 'debt' && game.debt
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : (game.phase === 'auction' && game.players.find((player) => player.id === game.auction?.currentBidderId)) || game.players[game.current]

  return (
    <div className="panel" id="game-panel-content" data-mobile-tab-active={mobileTab} ref={panelRef} tabIndex={-1} onClickCapture={(event) => {
      const target = event.target as HTMLElement
      // The second half of a double click on the dice: the purchase has just opened over them.
      if (event.detail > 1 && target.closest('[data-game-sheet="purchase"]')) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      const inReach = target.closest('.mobile-action-bar, .mobile-game-sheet') !== null
      const changed = performance.now() - sheetChangedAt.current <= SETTLE_MS
      if (!changed && target.closest('.mobile-action-bar__undo, .panel__sheet-undo')) return
      if (!inReach || !(changed || performance.now() - undoneAt.current <= SETTLE_MS)) {
        // The player has moved on; what they tap next is meant.
        undoneAt.current = -Infinity
        sheetChangedAt.current = -Infinity
        return
      }
      event.preventDefault()
      event.stopPropagation()
    }}>
      {/* An offer or a decision is never answered by a back gesture; only what the player opened closes. */}
      {mobileTab !== 'game' && <BackToClose below onClose={() => selectTab('game')} />}
      {tradeSheetOpen && <BackToClose onClose={() => setTradeSheetOpen(false)} />}
      {counterOpen && <BackToClose onClose={() => setCounteredTrade(undefined)} />}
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
        <button id="mobile-tab-game" type="button" role="tab" aria-selected={mobileTab === 'game'} tabIndex={mobileTab === 'game' ? 0 : -1} onClick={() => selectTab('game')}><TabIcon name="game" /><span>{ui.panel.tabGame}</span></button>
        <button id="mobile-tab-players" type="button" role="tab" aria-selected={mobileTab === 'players'} aria-controls="mobile-players-panel" tabIndex={mobileTab === 'players' ? 0 : -1} onClick={() => selectTab(mobileTab === 'players' ? 'game' : 'players')}><TabIcon name="players" /><span>{ui.panel.tabPlayers}</span></button>
        <button id="mobile-tab-properties" type="button" role="tab" aria-selected={mobileTab === 'properties'} aria-controls="mobile-properties-panel" tabIndex={mobileTab === 'properties' ? 0 : -1} onClick={() => selectTab(mobileTab === 'properties' ? 'game' : 'properties')}><TabIcon name="properties" /><span>{ui.panel.tabProperties}</span></button>
        <button id="mobile-tab-log" type="button" role="tab" aria-selected={mobileTab === 'log'} aria-controls="mobile-log-panel" tabIndex={mobileTab === 'log' ? 0 : -1} onClick={() => selectTab(mobileTab === 'log' ? 'game' : 'log')}><TabIcon name="log" /><span>{ui.panel.tabLog}</span></button>
      </nav>
      <section className="mobile-panel-tab-content" data-mobile-tab="log" id="mobile-log-panel" role="tabpanel" aria-labelledby="mobile-tab-log" tabIndex={0}>
        <GameLog game={visibleEvents === game.events ? game : { ...game, events: visibleEvents }} language={language} />
      </section>
      {game.phase !== 'gameOver' && (
        <div className="panel__restart">
          {confirmRestart === 'finish' ? (
            <section ref={restartDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="finish-heading" aria-describedby="finish-description" tabIndex={-1}>
              <h2 id="finish-heading">{finishNowTexts[language].title}</h2>
              <p id="finish-description">
                {interpolate(finishNowTexts[language].description, { player: getLeader(game).name, amount: money(calculateNetWorth(game, getLeader(game).id)) })}
                {game.debt && ` ${interpolate(finishNowTexts[language].debt, { player: game.players.find(({ id }) => id === game.debt?.debtorId)?.name ?? '' })}`}
              </p>
              {onFinishAfterRound && !isLastRound(game) && <button type="button" className="panel__finish-round" onClick={() => { setConfirmRestart(false); onFinishAfterRound() }}>{finishNowTexts[language].afterRound}</button>}
              <button type="button" className="panel__finish-now" onClick={() => { setConfirmRestart(false); onFinishNow?.() }}>{finishNowTexts[language].confirm}</button>
              <button type="button" onClick={() => setConfirmRestart(false)} data-dialog-initial-focus>{dictionary.common.cancel}</button>
            </section>
          ) : confirmRestart && (
            <section ref={restartDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="restart-heading" aria-describedby="restart-description" tabIndex={-1}>
              <h2 id="restart-heading">{dictionary.game.restartTitle}</h2>
              <p id="restart-description">{dictionary.game.restartDescription}</p>
              {onKeepForLater && <button type="button" className="panel__keep-game" onClick={() => { setConfirmRestart(false); onKeepForLater() }}>{dictionary.game.keepGame}</button>}
              <button type="button" onClick={onRestart}>{dictionary.game.confirmRestart}</button>
              <button type="button" onClick={() => setConfirmRestart(false)} data-dialog-initial-focus>{dictionary.common.cancel}</button>
            </section>
          )}
        </div>
      )}
      {game.phase === 'gameOver' && <GameOverSheet game={game} language={language} sheetRef={gameOverDialogRef} onNewGame={onNewGame} />}
      {game.bankruptcySummary && !closedNotices.includes(game.bankruptcySummary) && (
        <BankruptcyNotice game={game} language={language} summary={game.bankruptcySummary} close={noticeClose(game.bankruptcySummary, peopleOut ? peopleOutTexts[language].watch : undefined)}
          onShowResult={peopleOut && canSkipToHumanTurn ? onSkipToHumanTurn : undefined} />
      )}
      {cardStop
        ? drawnCard(cardStop.card.deck, edition.decks[cardStop.card.deck][cardStop.card.cardId].text, cardStop.resume && <button type="button" className="panel__notice-close" onClick={cardStop.resume} data-dialog-initial-focus>{dictionary.common.continue}</button>, cardWaits)
        : game.lastCard && !closedNotices.includes(game.lastCard) && !sheetsWait && lastDrawnCardId !== readCardId &&
          drawnCard(game.lastCard.deck, game.lastCard.text, noticeClose(game.lastCard))}
      {game.phase === 'jail' && decisionOpen && !sheetsWait && !tradeSheetOpen && game.players[game.current]?.controller !== 'computer' && (
        <JailSheet game={game} language={language} sheetRef={jailDialogRef} hints={hints} canPayBail={canPayBail} canUseJailCard={canUseJailCard} onPayBail={onPayBail} onUseJailCard={onUseJailCard} onRollForDoubles={onRollForDoubles} onRaiseMoney={raiseMoney} onChange={changeFromSheet} onUndo={undo} />
      )}
      {game.phase === 'decision' && decisionOpen && !sheetsWait && !tradeSheetOpen && game.players[game.current]?.controller !== 'computer' && (
        <PurchaseSheet game={game} language={language} sheetRef={purchaseDialogRef} spaceName={spaceName} hints={hints} canBuy={canBuy} onBuy={onBuy} onPass={onPass} onRaiseMoney={raiseMoney} onChange={changeFromSheet} onUndo={undo} />
      )}
      {game.phase === 'auction' && !sheetsWait && game.auction && (
        <AuctionSheet game={game} language={language} auction={game.auction} sheetRef={auctionDialogRef} isBankAuction={isBankAuction} hints={hints} onAuctionBid={onAuctionBid} onAuctionLimit={onAuctionLimit && ((playerId, limit) => {
          sheetChangedAt.current = performance.now()
          onAuctionLimit(playerId, limit)
        })} onAuctionDropOut={onAuctionDropOut} />
      )}
      {game.phase === 'debt' && !sheetsWait && game.debt && (
        <DebtSheet game={game} language={language} debt={game.debt} paymentQueue={paymentQueue} open={debtSheetOpen} sheetRef={debtDialogRef} bankruptcyDialogRef={bankruptcyDialogRef}
          canPayDebt={canPayDebt} confirmBankruptcy={confirmBankruptcy} onConfirmBankruptcy={askAboutBankruptcy} onPayDebt={onPayDebt} onDeclareBankruptcy={onDeclareBankruptcy}
          onManage={() => { setHiddenSheetKey(debtKey); selectTab('properties') }} onChange={changeFromSheet} onUndo={undo} />
      )}
      {counterTable && game.trade && (
        <TradeProposalForm
          game={counterTable}
          language={language}
          proposerId={game.trade.recipientId}
          counter={{ game, partnerId: game.trade.proposerId, offer: game.trade.request, request: game.trade.offer }}
          sectionRef={tradeCreateDialogRef}
          onClose={() => setCounteredTrade(undefined)}
          onSubmit={(_, offer, request) => onCounterTrade?.(offer, request)}
        />
      )}
      {game.phase === 'trade' && game.trade && !counterOpen && (
        <TradeSheet game={game} language={language} hints={hints} trade={game.trade} sheetRef={tradeDialogRef} acceptRef={tradeAcceptRef} revealed={tradeRevealed} sharedDevice={sharedDevice}
          onReveal={() => setRevealedTrade(game.trade)} onHaggle={onHaggle} onAcceptTrade={onAcceptTrade} onRejectTrade={onRejectTrade} onCounter={onCounterTrade && (() => setCounteredTrade(game.trade))} />
      )}
      {tradeSheetOpen && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && tradeProposer && (
        <TradeProposalForm
          game={game}
          language={language}
          proposerId={tradeProposer.id}
          wantedProperty={wantedTrade?.index}
          proposal={wantedTrade?.proposal}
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
          <Piece className="token" seat={game.players.findIndex((player) => player.id === actionPlayer?.id)} color={actionPlayer?.color} aria-hidden="true" />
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
              {canSkipToHumanTurn && <button type="button" className="mobile-action-bar__secondary" onClick={onSkipToHumanTurn}>{peopleOut ? peopleOutTexts[language].result : dictionary.game.skipToHuman}</button>}
            </>
          )}
          {!computerActs && game.phase === 'roll' && <button type="button" onClick={onRoll} aria-disabled={moving || undefined}>{game.doublesCount > 0 ? ui.panel.rollAgain : ui.panel.rollDice}</button>}
          {!computerActs && game.phase === 'endTurn' && <button type="button" className={turnEndsItself ? 'is-ending' : undefined} onClick={onEndTurn}>{dictionary.game.endTurn}</button>}
          {!computerActs && game.phase === 'debt' && game.debt && <>
            <button type="button" onClick={onPayDebt} disabled={!canPayDebt}>{interpolate(ui.panel.settleDebt, { amount: money(game.debt.amount) })}</button>
            {!canPayDebt && <button type="button" className="mobile-action-bar__secondary mobile-action-bar__bankruptcy" onClick={(event) => {
              // The question is in the debt sheet, which is hidden while the player looks at the properties.
              setHiddenSheetKey(null)
              askAboutBankruptcy(event.currentTarget)
            }}>{ui.panel.declareBankruptcy}</button>}
          </>}
          {/* The decision waits in its sheet while the person raises money for it. */}
          {!computerActs && decisionKey !== null && !decisionOpen && <>
            <button type="button" disabled={missing !== null} onClick={game.phase === 'jail' ? onPayBail : onBuy}>{missing !== null
              ? interpolate(raiseMoneyTexts[language].missing, { amount: money(missing) })
              : interpolate(raiseMoneyTexts[language][game.phase === 'jail' ? 'bail' : 'buy'], { amount: money(getDecisionCost(game)!) })}</button>
            <button type="button" className="mobile-action-bar__secondary" onClick={() => selectTab('game')}>{raiseMoneyTexts[language].back}</button>
          </>}
          {onUndo && !computerActs && (
            <button type="button" className="mobile-action-bar__secondary mobile-action-bar__trade mobile-action-bar__undo" aria-label={undoTexts[language].undo} title={undoTexts[language].undo} onClick={undo}><TabIcon name="undo" /></button>
          )}
          {!computerActs && ['roll', 'endTurn', 'debt'].includes(game.phase) && !game.trade && canHumanProposeTrade && (
            <button type="button" className="mobile-action-bar__secondary mobile-action-bar__trade" disabled={moving} aria-label={dictionary.dialogs.proposeTrade} title={dictionary.dialogs.proposeTrade}
              onClick={(event) => { setMobileTab('game'); tradeCreateOpenerRef.current = event.currentTarget; setTradeSheetOpen(true) }}><TabIcon name="trade" /></button>
          )}
          {game.phase === 'trade' && tradeRevealed && !computerTradeRecipient && <>
            <button type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
            <button type="button" className="panel__trade-reject mobile-action-bar__secondary" onClick={() => onRejectTrade?.()}>{dictionary.dialogs.rejectTrade}</button>
          </>}
        </div>
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <PropertiesTab game={game} language={language} propertyManager={propertyManager} moving={moving || tradeProposer?.controller === 'computer'} onMortgage={onMortgage} onUnmortgage={onUnmortgage}
          onBuildHouse={onBuildHouse} onBuildHotel={onBuildHotel} onChangeGroup={onChangeGroup} onSellBuilding={onSellBuilding} />
      )}
      <PlayersTab game={game} language={language} paymentQueue={paymentQueue} tradeRevealed={tradeRevealed} openedGames={openedGames} onChangePlayer={onChangePlayer} onChangingPlayer={onChangingPlayer} />
    </div>
  )
}