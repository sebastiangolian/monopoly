import type { ReactNode } from 'react'

export type TabIconName = 'game' | 'players' | 'properties' | 'log' | 'trade' | 'undo'

const paths: Record<TabIconName, ReactNode> = {
  game: <><rect x="3" y="3" width="18" height="18" rx="3" /><rect x="8" y="8" width="8" height="8" rx="1" /><path d="M8 3v5M16 3v5M8 16v5M16 16v5M3 8h5M3 16h5M16 8h5M16 16h5" /></>,
  players: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-4 3-6 6.500-6s5.900 2 6.500 6" /><path d="M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14.500c2.200.7 3.600 2.500 4 5.500" /></>,
  properties: <><path d="M3 11 12 4l9 7" /><path d="M5.500 9.500V20h13V9.500" /><path d="M10 20v-5.500h4V20" /></>,
  log: <><path d="M6 3h9l4 4v14H6z" /><path d="M9.500 11h6M9.500 15h6M9.500 7h2" /></>,
  undo: <><path d="M8 5 4 9l4 4" /><path d="M4 9h10a5.500 5.500 0 0 1 0 11H8" /></>,
  trade: <><path d="M4 8h14l-4-4M20 16H6l4 4" /></>,
}

/** Icons of the phone navigation; decorative, the buttons keep their text labels. */
export default function TabIcon({ name }: { name: TabIconName }) {
  return (
    <svg className="tab-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  )
}
