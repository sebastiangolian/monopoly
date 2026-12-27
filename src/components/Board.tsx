import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type CSSProperties } from 'react'
import { SPACES } from '../board/spaces'
import { getEdition } from '../editions'
import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import { getMovements, type CardStop, type Movement } from './movements'
import type { ChangeGame } from './propertyMoves'
import Space, { type BoardSide } from './Space'
import TableScene from './TableScene'
import { useTokenMotion } from './tokenMotion'

type BoardProps = {
  children?: ReactNode
  /** Rendered over the board stage, outside the zoom transform (e.g. game notifications). */
  overlay?: ReactNode
  game: GameState
  /** What waits on Free Parking for the players to see: it changes when a piece has arrived. */
  pot?: number
  language?: Language
  onMovementChange?: (moving: boolean) => void
  /**
   * Called when a piece stands on Chance or Community Chest and the card sends it on. The piece
   * waits for `resume`, so that the card is read before the move it causes; null when it goes on.
   */
  onCardStop?: (stop: CardStop | null) => void
  /** Phones only: elsewhere the card stands beside the board during the move. */
  /** The card of a computer player goes by itself after a moment (`show`), stays while the computers are paused (`hold`) or does not stop the piece (`skip`). */
  computerCards?: 'show' | 'hold' | 'skip'
  /** The pieces of computers move faster than those of people. */
  quickComputers?: boolean
  /** Lets a person build and mortgage from the details of a space. */
  onChangeGame?: ChangeGame
  /** Opens the trade form for a property of another player. */
  onAskForProperty?: (index: number) => void
}

const SIZE = 11
const MIN_ZOOM = 1
const MAX_ZOOM = 3
const ZOOM_STEP = 0.25
const DOUBLE_TAP_DELAY = 320
const JAIL_PAUSE_MS = 500
const JAIL_LEAP_MS = 700
/** How long the card of a computer player lies on the table before the piece goes on. */
export const COMPUTER_CARD_MS = 1500
/** Time a token takes to hop to the next space. A card can send it round the board, so long ways go faster. */
const STEP_MS = 170
const LONGEST_MOVE_MS = 2400

/** Fast computers: their pieces hurry as well, or the way of the piece is most of the time that people wait. */
const QUICK = 0.4

export function getStepDuration(steps: number, quick = false): number {
  return Math.round(Math.min(STEP_MS, LONGEST_MOVE_MS / Math.max(1, steps)) * (quick ? QUICK : 1))
}

type Point = { x: number; y: number }
type ZoomState = { scale: number; x: number; y: number }

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function clampZoom(scale: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale))
}

export function getZoomScaleFromGesture(startScale: number, startDistance: number, currentDistance: number): number {
  return clampZoom(startScale * currentDistance / Math.max(1, startDistance))
}

export function getZoomOffset(
  startOffset: number,
  startOrigin: number,
  nextOrigin: number,
  nextScale: number,
  startScale: number,
): number {
  return nextOrigin - (startOrigin - startOffset) * (nextScale / startScale)
}

export function getZoomKeyboardAction(
  key: string,
  modifiers: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } = {},
  targetIsButton = false,
): 'in' | 'out' | 'fit' | null {
  if (modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey || targetIsButton) return null
  if (key === '+' || key === '=') return 'in'
  if (key === '-' || key === '_') return 'out'
  if (key === '0') return 'fit'
  return null
}

function zoomLabels(language: Language) {
  return {
    en: { fit: 'Fit board', zoomIn: 'Zoom in', zoomOut: 'Zoom out', instructions: 'Use plus and minus to zoom, zero to fit the board. Pinch to zoom and drag to pan.' },
    pl: { fit: 'Dopasuj planszę', zoomIn: 'Powiększ planszę', zoomOut: 'Pomniejsz planszę', instructions: 'Użyj plusa i minusa, aby zmienić powiększenie, zera, aby dopasować planszę. Rozsuń palce, aby powiększyć, i przeciągnij, aby przesunąć.' },
    es: { fit: 'Ajustar tablero', zoomIn: 'Ampliar tablero', zoomOut: 'Reducir tablero', instructions: 'Usa más y menos para ampliar, cero para ajustar el tablero. Pellizca para ampliar y arrastra para mover.' },
  }[language]
}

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
  const direction = Math.sign(event.steps)
  return Array.from({ length: Math.abs(event.steps) }, (_, index) => (event.from + direction * (index + 1) + SPACES.length) % SPACES.length)
}

export default function Board({ children, overlay, game, pot = game.parkingPot, language = 'en', onMovementChange, onCardStop, computerCards = 'show', quickComputers = false, onChangeGame, onAskForProperty }: BoardProps) {
  const t = getUi(language)
  const activePlayer = game.players[game.current]
  // Space names come from the selected edition; the shared SPACES list only defines the layout.
  const spaces = getEdition(game.editionId).spaces.map(({ space }) => space)
  const [tokenPositions, setTokenPositions] = useState<Record<number, number>>(
    () => Object.fromEntries(game.players.map((player) => [player.id, player.position])),
  )
  const [movingPlayerId, setMovingPlayerId] = useState<number | null>(null)
  const processedEventId = useRef(game.events?.[game.events.length - 1]?.id ?? 0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const movementQueue = useRef<Movement[]>([])
  const animationRunning = useRef(false)
  const onMovementChangeRef = useRef(onMovementChange)
  onMovementChangeRef.current = onMovementChange
  const onCardStopRef = useRef(onCardStop)
  onCardStopRef.current = onCardStop
  const computerCardsRef = useRef(computerCards)
  computerCardsRef.current = computerCards
  const quickComputersRef = useRef(quickComputers)
  quickComputersRef.current = quickComputers
  // The way on from a computer's card whose time ran out while the computers are paused.
  const heldCard = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (computerCards !== 'hold') heldCard.current?.()
  }, [computerCards])
  const pointers = useRef<Map<number, Point>>(new Map())
  const gesture = useRef<{ scale: number; x: number; y: number; distance: number; center: Point } | null>(null)
  const lastTap = useRef(0)
  const [zoom, setZoom] = useState<ZoomState>({ scale: 1, x: 0, y: 0 })
  const labels = zoomLabels(language)
  const boardRef = useRef<HTMLDivElement>(null)
  const [stepMs, setStepMs] = useState(STEP_MS)
  useTokenMotion(boardRef, tokenPositions, movingPlayerId, stepMs)

  const fitBoard = () => setZoom({ scale: 1, x: 0, y: 0 })
  const changeZoom = (amount: number) => setZoom((current) => ({
    ...current,
    scale: clampZoom(current.scale + amount),
    ...(current.scale + amount <= MIN_ZOOM ? { x: 0, y: 0 } : {}),
  }))
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const action = getZoomKeyboardAction(
      event.key,
      event,
      event.target instanceof HTMLButtonElement,
    )
    if (!action) return
    event.preventDefault()
    if (action === 'in') changeZoom(ZOOM_STEP)
    else if (action === 'out') changeZoom(-ZOOM_STEP)
    else fitBoard()
  }
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.pointerType === 'touch') event.currentTarget.setPointerCapture(event.pointerId)
    const point = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, point)
    if (pointers.current.size === 1) {
      // A tap on a space opens its details and one on the dice rolls them, so only taps on the free
      // table count towards a double-tap.
      const onButton = event.target instanceof Element && event.target.closest('button') !== null
      const now = onButton ? 0 : Date.now()
      if (!onButton && now - lastTap.current < DOUBLE_TAP_DELAY) {
        const rect = event.currentTarget.getBoundingClientRect()
        const local = { x: event.clientX - rect.left, y: event.clientY - rect.top }
        setZoom((current) => {
          const scale = current.scale > 1 ? 1 : 2
          if (scale === 1) return { scale, x: 0, y: 0 }
          return { scale, x: local.x - (local.x - current.x) * (scale / current.scale), y: local.y - (local.y - current.y) * (scale / current.scale) }
        })
        lastTap.current = 0
        pointers.current.delete(event.pointerId)
        return
      }
      lastTap.current = now
      gesture.current = { ...zoom, distance: 0, center: point }
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = {
        ...zoom,
        distance: distance(a, b),
        center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      }
    }
  }
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const start = gesture.current
    if (!start) return
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const nextScale = getZoomScaleFromGesture(start.scale, start.distance, distance(a, b))
      const rect = event.currentTarget.getBoundingClientRect()
      const origin = { x: start.center.x - rect.left, y: start.center.y - rect.top }
      const nextOrigin = { x: center.x - rect.left, y: center.y - rect.top }
      setZoom({
        scale: nextScale,
        x: getZoomOffset(start.x, origin.x, nextOrigin.x, nextScale, start.scale),
        y: getZoomOffset(start.y, origin.y, nextOrigin.y, nextScale, start.scale),
      })
    } else if (start.scale > 1) {
      const point = pointers.current.get(event.pointerId)!
      setZoom({ scale: start.scale, x: start.x + point.x - start.center.x, y: start.y + point.y - start.center.y })
    }
  }
  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size === 1) {
      const point = [...pointers.current.values()][0]
      gesture.current = { ...zoom, distance: 0, center: point }
    } else {
      gesture.current = null
    }
  }

  useLayoutEffect(() => {
    const events = game.events ?? []
    const latestEventId = events[events.length - 1]?.id ?? 0
    if (latestEventId < processedEventId.current) {
      timers.current.forEach(clearTimeout)
      timers.current = []
      movementQueue.current = []
      heldCard.current = null
      animationRunning.current = false
      processedEventId.current = latestEventId
      setMovingPlayerId(null)
      setTokenPositions(Object.fromEntries(game.players.map((player) => [player.id, player.position])))
      onCardStopRef.current?.(null)
      onMovementChangeRef.current?.(false)
      return
    }
    movementQueue.current.push(...getMovements(events, processedEventId.current, spaces.findIndex((space) => space.type === 'corner' && space.kind === 'jail')))
    processedEventId.current = latestEventId

    const playNextMovement = () => {
      const next = movementQueue.current.shift()
      const movement = next?.event
      if (!next || !movement) {
        animationRunning.current = false
        setMovingPlayerId(null)
        onMovementChangeRef.current?.(false)
        return
      }

      if (movement.actorId === null) {
        playNextMovement()
        return
      }
      const player = game.players.find((candidate) => candidate.id === movement.actorId)
      if (!player) {
        playNextMovement()
        return
      }

      const reducedMotion = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const path = next.direct && !reducedMotion ? [movement.to] : getMovementPath(movement, reducedMotion)
      if (path.length === 0) {
        setTokenPositions((current) => ({ ...current, [player.id]: movement.to }))
        playNextMovement()
        return
      }

      if (!animationRunning.current) {
        animationRunning.current = true
        onMovementChangeRef.current?.(true)
      }
      setMovingPlayerId(player.id)
      const byComputer = player.controller === 'computer'
      const quick = byComputer && quickComputersRef.current
      const pace = quick ? QUICK : 1
      const duration = next.direct ? JAIL_LEAP_MS * pace : getStepDuration(path.length, quick)
      setStepMs(duration)
      if (!next.direct) setTokenPositions((current) => ({ ...current, [player.id]: movement.from }))

      const animateStep = (index: number) => {
        if (next.direct) {
          // First the space that sends the piece away, then the leap, and only then the rest of the game.
          timers.current.push(setTimeout(() => setTokenPositions((current) => ({ ...current, [player.id]: movement.to })), JAIL_PAUSE_MS * pace))
          timers.current.push(setTimeout(playNextMovement, (JAIL_PAUSE_MS + JAIL_LEAP_MS) * pace))
          return
        }
        timers.current.push(setTimeout(() => {
          setTokenPositions((current) => ({ ...current, [player.id]: path[index] }))
          if (index === path.length - 1) {
            playNextMovement()
          } else {
            animateStep(index + 1)
          }
        }, duration))
      }
      const card = next.card
      // Somebody else has moved since, for example after "Skip to my turn": the card is old news.
      const passed = movementQueue.current.some(({ event }) => event.actorId !== player.id)
      if (!card || (byComputer && (passed || computerCardsRef.current === 'skip'))) {
        animateStep(0)
        return
      }
      let waiting = true
      const resume = () => {
        if (!waiting) return
        waiting = false
        heldCard.current = null
        onCardStopRef.current?.(null)
        animateStep(0)
      }
      if (byComputer) timers.current.push(setTimeout(() => {
        if (computerCardsRef.current === 'hold') heldCard.current = resume
        else resume()
      }, COMPUTER_CARD_MS))
      onCardStopRef.current?.({ card, resume: byComputer ? undefined : resume })
    }

    if (!animationRunning.current) {
      if (movementQueue.current.length > 0) playNextMovement()
      else setTokenPositions(Object.fromEntries(game.players.map((player) => [player.id, player.position])))
    }
  }, [game.events, game.players])

  useEffect(() => () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    movementQueue.current = []
    heldCard.current = null
    animationRunning.current = false
    onCardStopRef.current?.(null)
    onMovementChangeRef.current?.(false)
  }, [])
  return (
    <section className="board-viewport" aria-label={t.boardLabel}>
      <div className="board-viewport__controls" data-zoomed={zoom.scale > MIN_ZOOM} role="group" aria-label={labels.instructions}>
        <button type="button" onClick={() => changeZoom(ZOOM_STEP)} aria-label={labels.zoomIn} disabled={zoom.scale >= MAX_ZOOM}>+</button>
        <button type="button" onClick={() => changeZoom(-ZOOM_STEP)} aria-label={labels.zoomOut} disabled={zoom.scale <= MIN_ZOOM}>−</button>
        <button type="button" onClick={fitBoard}>{labels.fit}</button>
        <span className="board-viewport__zoom" aria-live="polite">{Math.round(zoom.scale * 100)}%</span>
      </div>
      <div
        className="board-viewport__stage"
        role="group"
        aria-label={t.boardLabel}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div
          ref={boardRef}
          className="board"
          data-zoom-detail={zoom.scale >= 2 ? '' : undefined}
          style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`, '--board-zoom': zoom.scale } as CSSProperties}
        >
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
            pot={pot}
            language={language}
            tokens={game.players.filter((p) => !p.bankrupt && (tokenPositions[p.id] ?? p.position) === index)}
            activePlayerId={activePlayer?.id}
            movingPlayerId={movingPlayerId}
            onChangeGame={onChangeGame}
            onAskForProperty={onAskForProperty}
          />
        )
      })}
      <div className="board__center" role="group" aria-label={t.boardStatus}>
        <TableScene />
        {children}
      </div>
        </div>
        {overlay}
      </div>
    </section>
  )
}
