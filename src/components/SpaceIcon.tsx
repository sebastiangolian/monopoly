import type { ReactNode, SVGProps } from 'react'

export type SpaceIconName = 'jail' | 'train' | 'utility' | 'chance' | 'community'

const paths: Record<SpaceIconName, ReactNode> = {
  jail: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 3v18M15 3v18M4 8h16M4 16h16" /></>,
  train: <><rect x="5" y="3" width="14" height="15" rx="3" /><path d="M8 21 10 18M16 21l-2-3M5 13h14M8 7h.01M16 7h.01M9 10h6" /></>,
  utility: <><path d="M13 2 4 14h7l-1 8 10-13h-7z" /></>,
  chance: <><path d="M12 18h.01" /><path d="M9.1 9a3 3 0 1 1 5.2 2c-1.3 1.2-2.3 1.7-2.3 3" /><circle cx="12" cy="12" r="10" /></>,
  community: <><path d="M3 11a5.5 5.5 0 0 1 5.5-6h7a5.5 5.5 0 0 1 5.5 6z" /><path d="M3 11v8.5h18V11" /><path d="M10 9.5h4v4.5h-4z" /></>,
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
