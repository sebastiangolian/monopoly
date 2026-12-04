import { useEffect, useRef, useState } from 'react'
import { describeGameEvent } from './GameLog'
import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n'

type Props = { game: GameState; language: Language }

export const GAME_NOTIFICATION_DURATION_MS = 4200

const NOTIFIABLE_EVENTS = new Set<GameEvent['type']>([
  'propertyPurchased', 'rentPaid', 'cashCollected', 'payment',
  'taxPaid', 'cardDrawn', 'jail', 'auction', 'debt', 'bankruptcy',
  'propertyFinancing', 'buildingChanged', 'turnEnded', 'gameWon',
])

export function isNotifiableGameEvent(event: GameEvent): boolean {
  return NOTIFIABLE_EVENTS.has(event.type)
}

export default function GameNotifications({ game, language }: Props) {
  const latest = game.events?.[game.events.length - 1]
  const lastSeenId = useRef<number | null>(latest?.id ?? null)
  const latestRef = useRef(latest)
  const gameRef = useRef(game)
  const languageRef = useRef(language)
  latestRef.current = latest
  gameRef.current = game
  languageRef.current = language
  const [message, setMessage] = useState('')
  const [eventId, setEventId] = useState<number | null>(null)

  useEffect(() => {
    const event = latestRef.current
    if (!event || event.id === lastSeenId.current) return
    lastSeenId.current = event.id
    if (!isNotifiableGameEvent(event)) {
      setMessage('')
      setEventId(null)
      return
    }
    const game = gameRef.current
    const actor = event.actorId === null ? undefined : game.players.find((player) => player.id === event.actorId)
    const description = describeGameEvent(event, game, languageRef.current)
    setMessage(actor?.controller === 'computer'
      ? `${getDictionary(languageRef.current).game.computerActionAnnouncement.replace('{player}', actor.name)} ${description}`
      : description)
    setEventId(event.id)
    const timeout = window.setTimeout(() => {
      setMessage('')
      setEventId(null)
    }, GAME_NOTIFICATION_DURATION_MS)
    return () => window.clearTimeout(timeout)
  }, [latest?.id])

  return (
    <div className={message ? 'game-notification' : 'sr-only'} role="status" aria-live="polite" aria-atomic="true" aria-relevant="additions text" data-event-id={message ? eventId ?? undefined : undefined}>
      {message}
    </div>
  )
}
