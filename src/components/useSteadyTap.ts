import { useRef } from 'react'

const SETTLE_MS = 500

/**
 * After a move a different button often stands under the finger: "Redeem" where "Mortgage" was.
 * The returned check refuses a tap on another action right after the last one, so a double tap
 * does not undo the move and cost the interest. Repeating the same action stays quick.
 */
export function useSteadyTap(): (action: string) => boolean {
  const last = useRef<{ action: string; time: number } | null>(null)
  return (action) => {
    const now = performance.now()
    if (last.current && action !== last.current.action && now - last.current.time < SETTLE_MS) return false
    last.current = { action, time: now }
    return true
  }
}
