import { useEffect, useRef, useState } from 'react'
import { describeGameEvent } from './GameLog'
import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n'

type Props = { game: GameState; language: Language; movementPending?: boolean }
type QueuedNotification = { eventId: number; message: string }

export const GAME_NOTIFICATION_DURATION_MS = 4200

const NOTIFIABLE_EVENTS = new Set<GameEvent['type']>([
  'propertyPurchased', 'rentPaid', 'cashCollected', 'payment',
  'taxPaid', 'cardDrawn', 'jail', 'auction', 'debt', 'bankruptcy',
  'propertyFinancing', 'buildingChanged', 'turnEnded', 'gameWon',
])

export function isNotifiableGameEvent(event: GameEvent): boolean {
  return NOTIFIABLE_EVENTS.has(event.type)
}

export function getUnseenNotifiableEvents(events: readonly GameEvent[], lastSeenId: number): GameEvent[] {
  return events.filter((event) => event.id > lastSeenId && isNotifiableGameEvent(event))
}

export function canPresentNotification(movementPending: boolean, current: QueuedNotification | null, queuedCount: number): boolean {
  return !movementPending && current === null && queuedCount > 0
}

export default function GameNotifications({ game, language, movementPending = false }: Props) {
  const latest = game.events?.[game.events.length - 1]
  const lastSeenId = useRef<number>(latest?.id ?? 0)
  const [queue, setQueue] = useState<QueuedNotification[]>([])
  const [current, setCurrent] = useState<QueuedNotification | null>(null)

  // Enqueue every unseen event in its original domain order. Descriptions are
  // captured with the corresponding snapshot so later game transitions cannot
  // rewrite the meaning of an earlier event.
  useEffect(() => {
    const events = game.events ?? []
    const latestId = events[events.length - 1]?.id ?? 0
    if (latestId < lastSeenId.current) {
      lastSeenId.current = latestId
      setQueue([])
      setCurrent(null)
      return
    }

    const unseen = events.filter((event) => event.id > lastSeenId.current)
    if (unseen.length === 0) return

    const notifications = getUnseenNotifiableEvents(events, lastSeenId.current).map((event) => {
      const actor = event.actorId === null
        ? undefined
        : game.players.find((player) => player.id === event.actorId)
      const description = describeGameEvent(event, game, language)
      const message = actor?.controller === 'computer'
        ? `${getDictionary(language).game.computerActionAnnouncement.replace('{player}', actor.name)} ${description}`
        : description
      return { eventId: event.id, message }
    })
    lastSeenId.current = latestId
    if (notifications.length > 0) setQueue((pending) => [...pending, ...notifications])
  }, [game.events, game, language])

  // Do not dequeue or announce a notification until every movement generated
  // by the current transition (including card movement) has settled.
  useEffect(() => {
    if (!canPresentNotification(movementPending, current, queue.length)) return
    setCurrent(queue[0])
    setQueue((pending) => pending.slice(1))
  }, [movementPending, current, queue])

  useEffect(() => {
    if (!current) return
    const timeout = window.setTimeout(() => setCurrent(null), GAME_NOTIFICATION_DURATION_MS)
    return () => window.clearTimeout(timeout)
  }, [current])

  return (
    <div className={current ? 'game-notification' : 'sr-only'} role="status" aria-live="polite" aria-atomic="true" aria-relevant="additions text" data-event-id={current?.eventId}>
      {current?.message ?? ''}
    </div>
  )
}
