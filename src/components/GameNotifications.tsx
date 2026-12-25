import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { buildingRun } from './buildingRun'
import { groupsCompletedBy } from './completedGroups'
import { describeGameEvent } from './GameLog'
import MoneyTransfer from './MoneyTransfer'
import { getMoneyMove, type MoneyMove } from './moneyMove'
import TokenFigure from './TokenFigure'
import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n'
import { getUi, interpolate } from '../i18n/ui'

type Props = { game: GameState; language: Language; movementPending?: boolean }
export type GameNotification = { eventId: number; message: string; skipped: number; move?: MoneyMove | null; /** The player whose turn begins. */ nextPlayerId?: number }

export const GAME_NOTIFICATION_DURATION_MS = 4200
/** The banner of a new turn needs only a glance. */
export const TURN_BANNER_DURATION_MS = 1900

const NOTIFIABLE_EVENTS = new Set<GameEvent['type']>([
  'propertyPurchased', 'rentPaid', 'rentWaived', 'cashCollected', 'payment',
  'taxPaid', 'cardDrawn', 'jail', 'auction', 'debt', 'bankruptcy',
  'propertyFinancing', 'buildingChanged', 'turnEnded', 'lastRound', 'gameWon',
])

export function isNotifiableGameEvent(event: GameEvent): boolean {
  return NOTIFIABLE_EVENTS.has(event.type) || (event.type === 'purchaseDeclined' && Boolean(event.firstLap))
}

export function getUnseenNotifiableEvents(events: readonly GameEvent[], lastSeenId: number): GameEvent[] {
  return events.filter((event) => event.id > lastSeenId && isNotifiableGameEvent(event))
}

/**
 * Keep only the newest notification. Events that were never shown (older ones in the same
 * batch and a pending notification that is replaced before it appeared) are counted in
 * `skipped`, so the toast can point to the game log instead of replaying a backlog.
 */
export function collapseNotifications(pending: GameNotification | null, incoming: readonly Omit<GameNotification, 'skipped'>[]): GameNotification | null {
  if (incoming.length === 0) return pending
  const latest = incoming[incoming.length - 1]
  // Whose turn begins stands on the table anyway.
  const skipped = incoming.length - 1 + (pending ? pending.skipped + (pending.nextPlayerId === undefined ? 1 : 0) : 0)
  return { ...latest, skipped }
}

/** The payment for everything built at once. */
function withTotal(move: MoneyMove | null, built: readonly { amount: number }[]): MoneyMove | null {
  return move && built.length > 1 ? { ...move, amount: built.reduce((sum, { amount }) => sum + amount, 0) } : move
}

export function canPresentNotification(movementPending: boolean, pending: GameNotification | null): boolean {
  return !movementPending && pending !== null
}

export default function GameNotifications({ game, language, movementPending = false }: Props) {
  const latest = game.events?.[game.events.length - 1]
  const lastSeenId = useRef<number>(latest?.id ?? 0)
  const lastUndone = useRef(latest)
  const [pending, setPending] = useState<GameNotification | null>(null)
  const [current, setCurrent] = useState<GameNotification | null>(null)
  const dictionary = getDictionary(language)

  // Collect unseen events. Descriptions are captured with the corresponding snapshot so later
  // game transitions cannot rewrite the meaning of an earlier event. A newer event replaces the
  // visible notification at once, so the toast never trails the game.
  useEffect(() => {
    const events = game.events ?? []
    const latestId = events[events.length - 1]?.id ?? 0
    // What was taken back is not news any more, and its place in the log has been given to this.
    const undone = events[events.length - 1]
    if (undone?.type === 'undone' && undone !== lastUndone.current) {
      lastUndone.current = undone
      lastSeenId.current = latestId
      setPending({ eventId: undone.id, message: describeGameEvent(undone, game, language, []), skipped: 0 })
      setCurrent(null)
      return
    }
    if (latestId < lastSeenId.current) {
      lastSeenId.current = latestId
      setPending(null)
      setCurrent(null)
      return
    }

    const unseen = events.filter((event) => event.id > lastSeenId.current)
    if (unseen.length === 0) return

    const ui = getUi(language)
    // A trade is news only when it gives somebody a whole colour.
    const news = unseen.filter((event) => isNotifiableGameEvent(event) || groupsCompletedBy(event, game).length > 0)
    // Houses built with one tap are one piece of news with one price.
    const partOfLater = new Set(news.flatMap((event) => buildingRun(news, event).slice(0, -1)))
    const colours: string[] = []
    const notifications = news.filter((event) => !partOfLater.has(event as never)).map((event) => {
      const description = describeGameEvent(event, game, language, news)
      colours.push(...groupsCompletedBy(event, game).map(({ playerId, group }) =>
        interpolate(ui.panel.ownsColour, { player: game.players.find((player) => player.id === playerId)?.name ?? '', group: ui.colourGroups[group] })))
      // The lit card and the pieces show who acts; the words stay short.
      const message = description.replaceAll(` 🤖 (${ui.computerPlayer})`, '')
      return { eventId: event.id, message, move: withTotal(getMoneyMove(event), buildingRun(news, event)), nextPlayerId: event.type === 'turnEnded' ? event.nextPlayerId : undefined }
    })
    lastSeenId.current = latestId
    if (notifications.length > 0) {
      // The table keeps the news of a whole colour in the recap.
      const newest = notifications[notifications.length - 1]
      if (colours.length > 0) newest.message = `${newest.message} ${[...new Set(colours)].join(' ')}`
      setPending((queued) => collapseNotifications(queued, notifications))
      setCurrent(null)
    }
  }, [game.events, game, language, dictionary])

  // Do not show or announce a notification until every movement generated by the current
  // transition (including card movement) has settled.
  useEffect(() => {
    if (!canPresentNotification(movementPending, pending)) return
    setCurrent(pending)
    // News that has just been queued behind this one keeps its place.
    setPending((queued) => queued === pending ? null : queued)
  }, [movementPending, pending])

  const nextPlayer = current?.nextPlayerId !== undefined ? game.players.find((player) => player.id === current.nextPlayerId) : undefined
  const duration = nextPlayer ? TURN_BANNER_DURATION_MS : GAME_NOTIFICATION_DURATION_MS
  useEffect(() => {
    if (!current) return
    const timeout = window.setTimeout(() => setCurrent(null), duration)
    return () => window.clearTimeout(timeout)
  }, [current, duration])

  const more = current && current.skipped > 0
    ? dictionary.game.notificationMore.replace('{count}', String(current.skipped)).replace('{log}', dictionary.log.title)
    : ''

  return (
    <div
      className={!current ? 'sr-only' : nextPlayer ? 'game-notification game-notification--turn' : 'game-notification'}
      style={nextPlayer ? { '--player-color': nextPlayer.color } as CSSProperties : undefined}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-relevant="additions text"
      data-event-id={current?.eventId}
      // Tap to dismiss; the board stage behind the toast must not start a pan.
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => setCurrent(null)}
    >
      {nextPlayer ? <span className="sr-only">{current?.message}{more && ` ${more}`}</span> : current?.message ?? ''}
      {nextPlayer && (
        <span key={current?.eventId} className="turn-banner" data-player-number={game.players.indexOf(nextPlayer) + 1} aria-hidden="true">
          <span className="turn-banner__piece"><TokenFigure index={game.players.indexOf(nextPlayer)} /></span>
          <span className="turn-banner__text">
            <span className="turn-banner__label">{dictionary.common.turn}</span>
            <strong>{nextPlayer.name}</strong>
          </span>
        </span>
      )}
      {more && !nextPlayer && <span className="game-notification__more"> {more}</span>}
      {current?.move && <MoneyTransfer game={game} move={current.move} amount={formatCurrency(current.move.amount, getEdition(game.editionId), language)} />}
    </div>
  )
}
