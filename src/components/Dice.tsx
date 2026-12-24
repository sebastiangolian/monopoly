/** Pip positions on a 3×3 grid (row, column) for each die value. */
const PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]],
}

type DiceProps = {
  /** The last roll, or null before the first roll (blank flat faces; cubes lie on any side). */
  dice: readonly [number, number] | null
  label: string
  /** What unrolled cubes show: the roll of the player before. */
  resting?: readonly [number, number]
  /** Changes on every roll; remounting the faces replays the roll animation. */
  rollId?: number
  className?: string
  /** Phones: draws cubes that tumble onto the table instead of flat faces. */
  solid?: boolean
}

function Pips({ value }: { value: number }) {
  return (PIPS[value] ?? []).map(([row, column]) => (
    <span key={`${row}-${column}`} className="die__pip" style={{ gridRow: row, gridColumn: column }} />
  ))
}

/** Stage 55: two dice with pips, shown in every phase; the roll animation honours reduced motion in CSS. */
export default function Dice({ dice, label, resting, rollId = 0, className = '', solid = false }: DiceProps) {
  return (
    <span className={`dice ${className}`.trim()} role="img" aria-label={label} data-rolled={dice ? 'true' : 'false'}>
      {[0, 1].map((index) => {
        const value = (dice ?? (solid ? resting : null))?.[index] ?? 0
        return (
          <span key={`${rollId}-${index}`} className={solid ? 'die die--solid' : 'die'} data-value={value} aria-hidden="true">
            {solid
              ? <span className="die__cube">{[1, 2, 3, 4, 5, 6].map((face) => <span key={face} className={`die__face die__face--${face}`}><Pips value={face} /></span>)}</span>
              : <Pips value={value} />}
          </span>
        )
      })}
    </span>
  )
}
