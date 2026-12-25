import { useEffect, useLayoutEffect, useRef } from 'react'

/** The second half of a double tap comes within this time. */
const DOUBLE_TAP_MS = 400

/**
 * When the game moves on, another button often appears just where the last one was tapped: "Roll dice" of the next
 * player where "End turn" was. The second half of a double tap must not press it. Only the button under that very
 * place waits for a moment, so that somebody who plays quickly is not held up elsewhere. The keyboard has a guard of
 * its own in useKeepFocus.
 */
export function useDoubleTapGuard(moment: string): void {
  const tap = useRef<{ x: number; y: number; time: number } | null>(null)
  useEffect(() => {
    const remember = (event: MouseEvent) => {
      // A key press on a button also makes a click, without a place.
      if (event.detail > 0) tap.current = { x: event.clientX, y: event.clientY, time: performance.now() }
    }
    document.addEventListener('click', remember, true)
    return () => document.removeEventListener('click', remember, true)
  }, [])
  useLayoutEffect(() => {
    const last = tap.current
    if (!last) return
    let held: Element | undefined | null
    let frame = 0
    const release = () => { held?.removeAttribute('data-settling'); held = null }
    // Looked up again in every frame, because sheets slide in under the finger.
    const hold = () => {
      release()
      if (performance.now() - last.time > DOUBLE_TAP_MS) return
      held = document.elementFromPoint(last.x, last.y)?.closest('button, a, input, select, label')
      held?.setAttribute('data-settling', '')
      frame = requestAnimationFrame(hold)
    }
    hold()
    return () => { cancelAnimationFrame(frame); release() }
  }, [moment])
}
