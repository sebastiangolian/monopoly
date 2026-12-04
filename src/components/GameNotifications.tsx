import { useEffect, useRef, useState } from 'react'
import { describeGameEvent } from './GameLog'
import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'

type Props = { game: GameState; language: Language }

const NOTIFIABLE_EVENTS = new Set<GameEvent['type']>([
  'propertyPurchased', 'purchaseDeclined', 'rentPaid', 'cashCollected', 'payment',
  'taxPaid', 'cardDrawn', 'jail', 'auction', 'debt', 'bankruptcy',
  'propertyFinancing', 'buildingChanged', 'turnEnded', 'gameWon',
])

export default function GameNotifications({ game, language }: Props) {
  const latest = game.events?.[game.events.length - 1]
  const lastSeenId = useRef<number | null>(latest?.id ?? null)
  const [message, setMessage] = useState('')
  const [eventId, setEventId] = useState<number | null>(null)

  useEffect(() => {
    if (!latest || latest.id === lastSeenId.current) return
    lastSeenId.current = latest.id
    if (!NOTIFIABLE_EVENTS.has(latest.type)) return
    setMessage(describeGameEvent(latest, game, language))
    setEventId(latest.id)
    const timeout = window.setTimeout(() => {
      setMessage('')
      setEventId(null)
    }, 4200)
    return () => window.clearTimeout(timeout)
  }, [latest, game, language])

  if (!message) return null
  return (
    <div className="game-notification" role="status" aria-live="polite" aria-atomic="true" data-event-id={eventId}>
      {message}
    </div>
  )
}
