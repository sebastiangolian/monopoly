import { createContext, useContext, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'

/** The figures a player can choose; the first four belong to the seats until somebody chooses. */
const FIGURES: readonly ReactNode[] = [
  <path key="car" d="M3 15.500v-3.200c0-.8.5-1.500 1.300-1.700l1.900-.5 2-3.400c.4-.7 1-1 1.700-1h4.600c.7 0 1.300.3 1.700.9l2.200 3.300 1.500.4c.7.2 1.100.8 1.100 1.500v3.700h-1.600a2.500 2.500 0 0 0-5 0H9.600a2.500 2.500 0 0 0-5 0zM9.700 7.600 8.300 10h3.300V7.600zm3.500 0V10h3.400l-1.500-2.400zM7.100 14.200a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200zm9.800 0a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200z" />,
  <path key="boat" d="M11 3.500v11H4.500zM12.700 5.500c3 1.800 5 5 5.400 9h-5.400zM3.500 16h17c-.6 2.700-2.400 4.300-5 4.300H8.500c-2.600 0-4.400-1.600-5-4.300z" />,
  <path key="rocket" d="M12 2.500c3 2.300 4.300 5.300 4.300 8.500 0 .8-.1 1.600-.2 2.300l2.700 2.700v4l-3.600-1.900H8.800L5.200 20v-4l2.700-2.700a14 14 0 0 1-.2-2.300c0-3.200 1.300-6.200 4.300-8.500zm0 5.700a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM10.300 19h3.400L12 22z" />,
  <path key="cat" d="M5 4.200 9 7a9.500 9.500 0 0 1 6 0l4-2.800v8.300c0 4-3.100 7-7 7s-7-3-7-7zM9.300 11a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zm5.400 0a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zM10.800 15l1.200 1.200 1.200-1.200z" />,
  <path key="plane" d="M12 2c.9 0 1.500.9 1.500 2.200v5l7.500 4.600v2.200l-7.500-2.300v4.300l2.500 1.900v1.600l-4-1-4 1v-1.600l2.500-1.900v-4.300L3 16v-2.200l7.500-4.600v-5C10.500 2.900 11.100 2 12 2z" />,
  <path key="duck" d="M15 3.500a4 4 0 0 1 3.900 3.100l2.900 1.200-2.800 1.500a4 4 0 0 1-1.500 1.900c1.600 1 2.500 2.400 2.500 4.100 0 3-2.700 5-6.700 5H9.500c-4.100 0-7-2.700-7-6.800 0-.9.1-1.700.4-2.500 1.200 1.300 2.700 1.800 4.500 1.800 2.600 0 4-1 4-2.300 0-1-.4-1.700-.4-3a4 4 0 0 1 4-4zM15.700 6a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" />,
  <path key="umbrella" d="M12 2.500c.5 0 .9.4.9.9V4c4.600.4 8.100 4 8.600 8.800-1-.9-2-1.300-3.100-1.300s-2.200.5-3.100 1.500c-.7-.8-1.500-1.300-2.400-1.400v6.900a2.900 2.900 0 0 1-5.800 0h1.800a1.100 1.100 0 0 0 2.200 0v-6.900c-.9.1-1.700.6-2.400 1.400-.9-1-2-1.500-3.100-1.500s-2.100.4-3.100 1.300C3 8 6.500 4.400 11.100 4v-.6c0-.5.4-.9.9-.9z" />,
  <path key="hat" d="M7 3.500h10l-.7 9.500H7.700zM7.800 14.300h8.400l.1 1.700c2.300-.3 4-.9 5.200-1.700.3 2.900-3.900 5.200-9.500 5.200s-9.800-2.300-9.500-5.200c1.200.8 2.900 1.400 5.200 1.700z" />,
]

/** The figure of every seat; without it each seat has the figure of its number. */
export const PiecesContext = createContext<readonly (number | undefined)[]>([])

/** The playing piece of the player at a seat, or a given figure, drawn in the current text colour. */
export default function TokenFigure({ index = 0, figure }: { index?: number; figure?: number }) {
  const chosen = useContext(PiecesContext)[index]
  return (
    <svg className="token-figure" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true" focusable="false">
      {FIGURES[(figure ?? chosen ?? Math.max(0, index)) % FIGURES.length]}
    </svg>
  )
}

type PieceProps = ComponentPropsWithoutRef<'span'> & {
  seat: number
  figure?: number
  /** Without it the piece has the player colour of the element around it. */
  color?: string
  /** Adds the head of a robot: a computer plays with it. */
  computer?: boolean
}

/** A playing piece: a token with a rim in the colour of its player. The class of its place says only how large it is. */
export function Piece({ seat, figure, color, computer = false, className = '', style, ...rest }: PieceProps) {
  return (
    <span className={`piece ${className}`.trim()} data-player-number={seat + 1} style={color ? { ...style, '--player-color': color } as CSSProperties : style} {...rest}>
      <TokenFigure index={seat} figure={figure} />
      {computer && <ComputerMark />}
    </span>
  )
}

/** On the piece of a computer: the head of a robot, drawn for a dozen pixels, which no emoji is. */
export function ComputerMark() {
  return (
    <svg className="space__token-controller" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path className="computer-mark__head" d="M7 1v3M3.500 4h7a2 2 0 0 1 2 2v4.500a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <path className="computer-mark__eyes" d="M4.900 6.500v2.700M9.100 6.500v2.700" />
    </svg>
  )
}
