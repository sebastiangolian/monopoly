import type { ReactNode } from 'react'

export type SpaceArtName = 'go' | 'jail' | 'car' | 'siren' | 'train' | 'bulb' | 'tap' | 'coins' | 'gem' | 'question' | 'chest'

const INK = '#22302a'

/** Small drawings on a 32 × 32 field, readable from about 14 px. */
const drawings: Record<SpaceArtName, ReactNode> = {
  // The way the pieces leave GO.
  go: <path d="M29 12H15V5L3 16l12 11v-7h14z" fill="#d6322b" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />,
  jail: (
    <>
      <rect x="4" y="4" width="24" height="24" rx="2.5" fill="#f29a3a" stroke={INK} strokeWidth="1.8" />
      <circle cx="16" cy="16" r="7" fill="#fbdcb8" stroke={INK} strokeWidth="1.3" />
      <path d="M13 15h.01M19 15h.01" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M13 20c1.8-1.7 4.2-1.7 6 0" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M10 4v24M16 4v24M22 4v24" stroke={INK} strokeWidth="1.8" />
    </>
  ),
  car: (
    <>
      <path d="M8 8.5h16l3 7.5H5z" fill="#cfe8f7" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="3" y="15" width="26" height="9.5" rx="3" fill="#d6322b" stroke={INK} strokeWidth="1.6" />
      <path d="M6 24.5v3h4v-3M22 24.5v3h4v-3" fill={INK} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="8" cy="19.5" r="2" fill="#ffe27a" stroke={INK} strokeWidth="1" />
      <circle cx="24" cy="19.5" r="2" fill="#ffe27a" stroke={INK} strokeWidth="1" />
      <path d="M13 20h6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  siren: (
    <>
      <path d="M9 23v-7a7 7 0 0 1 14 0v7z" fill="#2f6fd0" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M13 21v-4.5a3.5 3.5 0 0 1 2.5-3.3" fill="none" stroke="#bcd8fb" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="5.5" y="23" width="21" height="5" rx="1.5" fill="#4a5750" stroke={INK} strokeWidth="1.4" />
      <path d="M16 3v3M6 7l2 2.2M26 7l-2 2.2M2.5 15.5H5.5M26.5 15.5h3" stroke="#d6322b" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  train: (
    <>
      <path d="M18 5h10v3h-1.5v14H5v-9h3V8h4v5h6z" fill="#3d4a55" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="20.5" y="9.5" width="4.5" height="5" fill="#ffe27a" />
      <path d="M5 18.5h22" stroke="#d6322b" strokeWidth="2.4" />
      <circle cx="9.5" cy="24" r="3.5" fill="#c9d1d6" stroke={INK} strokeWidth="1.5" />
      <circle cx="21.5" cy="23.5" r="4" fill="#c9d1d6" stroke={INK} strokeWidth="1.5" />
      <path d="M9 5.5c-1.5-2-3-1.5-4.5-2.5" fill="none" stroke="#8b979e" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  bulb: (
    <>
      <path d="M11 21c0-3-4-4.5-4-10a9 9 0 0 1 18 0c0 5.5-4 7-4 10z" fill="#ffd54a" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M13 21v-6l3 2 3-2v6" fill="none" stroke="#b97a00" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M11.5 21h9v5l-2.5 3h-4l-2.5-3z" fill="#98a4a0" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    </>
  ),
  tap: (
    <>
      <path d="M4 10h13a8 8 0 0 1 8 8h-6a3 3 0 0 0-3-3H4z" fill="#a9b7be" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 10V6M8 5h8" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 20.5c2.2 3 3.3 4.4 3.3 6a3.3 3.3 0 0 1-6.6 0c0-1.6 1.1-3 3.3-6z" fill="#3b95e6" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
    </>
  ),
  coins: (
    <>
      <path d="M4 20v5c0 2 4 3 8 3s8-1 8-3v-5" fill="#e0a82e" stroke={INK} strokeWidth="1.5" />
      <ellipse cx="12" cy="20" rx="8" ry="3.2" fill="#ffd866" stroke={INK} strokeWidth="1.5" />
      <circle cx="20.5" cy="11.5" r="8" fill="#ffd866" stroke={INK} strokeWidth="1.6" />
      <path d="M17.5 14.5l6-6M18 9h.01M23 14h.01" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  gem: (
    <>
      <circle cx="16" cy="21" r="7.5" fill="none" stroke="#d99a1c" strokeWidth="3" />
      <circle cx="16" cy="21" r="9" fill="none" stroke={INK} strokeWidth="0.9" />
      <circle cx="16" cy="21" r="6" fill="none" stroke={INK} strokeWidth="0.9" />
      <path d="M11 3h10l4 5-9 8-9-8z" fill="#8fdcf5" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7 8h18M12.5 8l3.5 8 3.5-8" fill="none" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    </>
  ),
  question: (
    <>
      <path d="M10 11.5a6 6 0 1 1 9 5.2c-2.2 1.3-3 2.3-3 4.3" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M10 11.5a6 6 0 1 1 9 5.2c-2.2 1.3-3 2.3-3 4.3" fill="none" stroke="#ef7d1a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="16" cy="27" r="2.7" fill="#ef7d1a" stroke={INK} strokeWidth="1.5" />
    </>
  ),
  chest: (
    <>
      <path d="M4 15a7 7 0 0 1 7-8h10a7 7 0 0 1 7 8z" fill="#b8722c" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="4" y="15" width="24" height="11.5" rx="1.5" fill="#9a5a1e" stroke={INK} strokeWidth="1.6" />
      <path d="M9 7.5V26M23 7.5V26" stroke="#ffd866" strokeWidth="2" />
      <rect x="13" y="13" width="6" height="6.5" rx="1.2" fill="#ffd866" stroke={INK} strokeWidth="1.3" />
      <path d="M16 15.5v1.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
}

export function SpaceArt({ name }: { name: SpaceArtName }) {
  return <svg viewBox="0 0 32 32" width="1em" height="1em" data-art={name} aria-hidden="true" focusable="false">{drawings[name]}</svg>
}
