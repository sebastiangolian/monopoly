import type { ReactNode } from 'react'

/** One figure per player number: car, sailing boat, rocket, cat. */
const FIGURES: readonly ReactNode[] = [
  <path key="car" d="M3 15.500v-3.200c0-.8.5-1.500 1.300-1.700l1.900-.5 2-3.400c.4-.7 1-1 1.700-1h4.600c.7 0 1.300.3 1.700.9l2.200 3.300 1.500.4c.7.2 1.100.8 1.100 1.500v3.700h-1.600a2.500 2.500 0 0 0-5 0H9.600a2.500 2.500 0 0 0-5 0zM9.700 7.600 8.300 10h3.300V7.600zm3.500 0V10h3.400l-1.500-2.400zM7.100 14.200a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200zm9.800 0a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200z" />,
  <path key="boat" d="M11 3.500v11H4.500zM12.700 5.500c3 1.800 5 5 5.400 9h-5.400zM3.500 16h17c-.6 2.700-2.400 4.300-5 4.300H8.500c-2.600 0-4.400-1.600-5-4.300z" />,
  <path key="rocket" d="M12 2.500c3 2.300 4.300 5.300 4.300 8.500 0 .8-.1 1.600-.2 2.300l2.700 2.700v4l-3.600-1.900H8.800L5.200 20v-4l2.700-2.700a14 14 0 0 1-.2-2.300c0-3.200 1.300-6.200 4.300-8.500zm0 5.700a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM10.300 19h3.400L12 22z" />,
  <path key="cat" d="M5 4.200 9 7a9.500 9.500 0 0 1 6 0l4-2.800v8.300c0 4-3.100 7-7 7s-7-3-7-7zM9.300 11a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zm5.400 0a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zM10.800 15l1.200 1.200 1.200-1.200z" />,
]

/** The player's playing piece, drawn in the current text colour. */
export default function TokenFigure({ index }: { index: number }) {
  return (
    <svg className="token-figure" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true" focusable="false">
      {FIGURES[Math.max(0, index) % FIGURES.length]}
    </svg>
  )
}
