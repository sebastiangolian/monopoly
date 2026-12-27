import { useId, useLayoutEffect, useRef } from 'react'
import { HALF, PIPS, ROLL_MS, ROUNDING, rollFrame, type DieFrame } from './dieModel'

type DiceProps = {
  /** The last roll, or null before the first roll (the dice lie on any side). */
  dice: readonly [number, number] | null
  label: string
  /** What unrolled dice show: the roll of the player before. */
  resting?: readonly [number, number]
  /** Changes on every roll; new dice replay the roll. */
  rollId?: number
  className?: string
}

/** Unrolled dice at the start of a game. */
const ANY_SIDE = [5, 6] as const
const PLATE = HALF - ROUNDING * 0.42

/** Draws a frame of the roll into a die that React has rendered. */
function draw(die: SVGSVGElement, { view, body, shadow, opacity }: DieFrame) {
  const [shade, solid] = die.querySelectorAll(':scope > .die__shadow, :scope > .die__solid')
  shade.setAttribute('transform', shadow.transform)
  shade.setAttribute('opacity', `${shadow.opacity * opacity}`)
  solid.setAttribute('transform', body)
  solid.setAttribute('opacity', `${opacity}`)
  solid.querySelectorAll(':scope > path').forEach((path) => path.setAttribute('d', view.body))
  solid.querySelectorAll('.die__face').forEach((face, index) => {
    const { visible, transform, fill } = view.faces[index]
    face.setAttribute('visibility', visible ? 'visible' : 'hidden')
    if (!visible) return
    face.setAttribute('transform', transform)
    face.setAttribute('fill', fill)
  })
}

function Die({ value, index, rollId, rolled }: { value: number; index: number; rollId: number; rolled: boolean }) {
  const die = useRef<SVGSVGElement>(null)
  const id = useId()
  const lies = value || ANY_SIDE[index]
  const { view, body, shadow } = rollFrame(lies, index, rollId, 1)

  // Rolls once, when the die appears: a new roll is a new die. React has already drawn how it ends, so nothing waits for the roll.
  useLayoutEffect(() => {
    const element = die.current
    if (!element || !rolled || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== false) return
    let start: number | undefined
    let frame = 0
    const step = (now: number) => {
      start ??= now
      const part = Math.min(1, (now - start) / ROLL_MS[index])
      draw(element, rollFrame(lies, index, rollId, part))
      if (part < 1) frame = requestAnimationFrame(step)
    }
    draw(element, rollFrame(lies, index, rollId, 0))
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      draw(element, rollFrame(lies, index, rollId, 1))
    }
  }, [])

  return (
    <svg ref={die} className="die" data-value={value} viewBox="-55 -55 110 110" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}shadow`}><stop offset="0.55" stopColor="#0c2a1c" stopOpacity="0.5" /><stop offset="1" stopColor="#0c2a1c" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}shade`} cx="0.35" cy="0.2" r="0.95"><stop offset="0.4" stopColor="#4a3510" stopOpacity="0" /><stop offset="1" stopColor="#4a3510" stopOpacity="0.3" /></radialGradient>
      </defs>
      <ellipse className="die__shadow" cx="6" cy="22" rx="68" ry="50" fill={`url(#${id}shadow)`} transform={shadow.transform} opacity={shadow.opacity} />
      <g className="die__solid" transform={body}>
        <path d={view.body} fill={view.edge} />
        {view.faces.map((face) => (
          <g key={face.value} className={`die__face die__face--${face.value}`} visibility={face.visible ? 'visible' : 'hidden'} transform={face.transform} fill={face.fill}>
            <rect x={-PLATE} y={-PLATE} width={2 * PLATE} height={2 * PLATE} rx={ROUNDING} />
            {PIPS[face.value].map(([x, y]) => <circle key={`${x} ${y}`} className="die__pip" cx={x * 22} cy={y * 22} r={face.value === 1 ? 11.5 : 9.5} />)}
          </g>
        ))}
        <path className="die__rim" d={view.body} fill={`url(#${id}shade)`} />
      </g>
    </svg>
  )
}

/** Two dice as they lie on the table, the rolled value on top; a new roll tumbles onto the table. */
export default function Dice({ dice, label, resting, rollId = 0, className = '' }: DiceProps) {
  return (
    <span className={`dice ${className}`.trim()} role="img" aria-label={label} data-rolled={dice ? 'true' : 'false'}>
      {([0, 1] as const).map((index) => (
        <Die key={`${rollId}-${index}`} index={index} value={(dice ?? resting)?.[index] ?? 0} rollId={rollId} rolled={dice !== null} />
      ))}
    </span>
  )
}
