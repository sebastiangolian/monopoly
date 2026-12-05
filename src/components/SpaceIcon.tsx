import type { ReactNode, SVGProps } from 'react'

export type SpaceIconName = 'go' | 'jail' | 'parking' | 'police' | 'train' | 'utility' | 'tax' | 'chance' | 'community'

const paths: Record<SpaceIconName, ReactNode> = {
  go: <><path d="M4 12h15" /><path d="m13 5 7 7-7 7" /><path d="M4 5v14" /></>,
  jail: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 3v18M15 3v18M4 8h16M4 16h16" /></>,
  parking: <><path d="M7 21V3h6a6 6 0 0 1 0 12H7" /><path d="M7 9h6a0 0 0 0 0 0 0" /></>,
  police: <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  train: <><rect x="5" y="3" width="14" height="15" rx="3" /><path d="M8 21 10 18M16 21l-2-3M5 13h14M8 7h.01M16 7h.01M9 10h6" /></>,
  utility: <><path d="M13 2 4 14h7l-1 8 10-13h-7z" /></>,
  tax: <><circle cx="12" cy="12" r="9" /><path d="M8 8h.01M16 16h.01M17 7 7 17" /></>,
  chance: <><path d="M12 18h.01" /><path d="M9.1 9a3 3 0 1 1 5.2 2c-1.3 1.2-2.3 1.7-2.3 3" /><circle cx="12" cy="12" r="10" /></>,
  community: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
}

export function SpaceIcon({ name, className, ...props }: SVGProps<SVGSVGElement> & { name: SpaceIconName }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  )
}
