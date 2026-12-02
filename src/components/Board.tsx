import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SPACES } from '../board/spaces'
import { getEdition } from '../editions'
import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import Space, { type BoardSide } from './Space'
import { describeGameEvent } from './GameLog'

type BoardProps = {
  children?: ReactNode
  game: GameState
  language?: Language
}

const SIZE = 11

/** Maps a space index (0 = GO, clockwise) to its grid cell and board side. */
function place(index: number): { row: number; col: number; side: BoardSide } {
  if (index % 10 === 0) {
    const corners = [
      { row: SIZE, col: SIZE },
      { row: SIZE, col: 1 },
      { row: 1, col: 1 },
      { row: 1, col: SIZE },
    ]
    return { ...corners[index / 10], side: 'corner' }
  }
  if (index < 10) return { row: SIZE, col: SIZE - index, side: 'bottom' }
  if (index < 20) return { row: SIZE - (index - 10), col: 1, side: 'left' }
  if (index < 30) return { row: 1, col: index - 20 + 1, side: 'top' }
  return { row: index - 30 + 1, col: SIZE, side: 'right' }
}

export function getMovementPath(event: Extract<GameEvent, { type: 'playerMoved' }>, reducedMotion = false): number[] {
  if (reducedMotion) return []
  return Array.from({ length: Math.max(0, event.steps) }, (_, index) => (event.from + index + 1) % SPACES.length)
}

export default function Board({ children, game, language = 'en' }: BoardProps) {
  const t = getUi(language)
  const activePlayer = game.players[game.current]
  const [tokenPositions, setTokenPositions] = useState<Record<number, number>>(
    () => Object.fromEntries(game.players.map((player) => [player.id, player.position])),
  )
  const [movingPlayerId, setMovingPlayerId] = useState<number | null>(null)
  const processedEventId = useRef(game.events?.[game.events.length - 1]?.id ?? 0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    const events = game.events ?? []
    const latestEventId = events[events.length - 1]?.id ?? processedEventId.current
    const movement = [...events].reverse().find(
      (event): event is Extract<GameEvent, { type: 'playerMoved' }> =>
        event.id > processedEventId.current && event.type === 'playerMoved',
    )
    processedEventId.current = latestEventId

    if (!movement || movement.actorId === null) {
      setTokenPositions(Object.fromEntries(game.players.map((player) => [player.id, player.position])))
      setMovingPlayerId(null)
      return
    }

    const player = game.players.find((candidate) => candidate.id === movement.actorId)
    if (!player) return
    const reducedMotion = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const path = getMovementPath(movement, reducedMotion)
    setTokenPositions((current) => ({ ...current, [player.id]: movement.from }))
    setMovingPlayerId(player.id)
    path.forEach((position, index) => {
      timers.current.push(setTimeout(() => {
        setTokenPositions((current) => ({ ...current, [player.id]: position }))
        if (index === path.length - 1) setMovingPlayerId(null)
      }, (index + 1) * 170))
    })
    if (path.length === 0) {
      setTokenPositions((current) => ({ ...current, [player.id]: movement.to }))
      setMovingPlayerId(null)
    }
  }, [game.events])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  // Space names come from the selected edition; the shared SPACES list only defines the layout.
  const spaces = getEdition(game.editionId).spaces.map(({ space }) => space)
  return (
    <div className="board" role="group" aria-label={t.boardLabel}>
      {spaces.map((space, index) => {
        const { row, col, side } = place(index)
        return (
          <Space
            key={index}
            space={space}
            index={index}
            side={side}
            style={{ gridRow: row, gridColumn: col }}
            game={game}
            language={language}
            tokens={game.players.filter((p) => !p.bankrupt && (tokenPositions[p.id] ?? p.position) === index)}
            activePlayerId={activePlayer?.id}
            movingPlayerId={movingPlayerId}
          />
        )
      })}
      <div className="board__center" role="group" aria-label={t.boardStatus}>
        <div className="board__mobile-status">
          <strong className="board__mobile-player">{activePlayer?.name ?? t.boardStatus}</strong>
          {game.dice && <span className="board__mobile-dice" aria-label={`Dice: ${game.dice[0]} and ${game.dice[1]}`}>
            <span>{game.dice[0]}</span><span>{game.dice[1]}</span>
          </span>}
          {game.events?.length ? (
            <p className="board__mobile-message">{describeGameEvent(game.events[game.events.length - 1], game, language)}</p>
          ) : <p className="board__mobile-message">{t.boardStatus}</p>}
        </div>
        {children}
      </div>
    </div>
  )
}
