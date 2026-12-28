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
  const tap = useRef<{ x: number; y: number; time: number; answered: boolean } | null>(null)
  useEffect(() => {
    const remember = (event: MouseEvent) => {
      // A key press on a button also makes a click, without a place.
      if (event.detail === 0) return
      const latest = { x: event.clientX, y: event.clientY, time: performance.now(), answered: false }
      tap.current = latest
      // React shows what a tap has changed before the next task begins.
      window.setTimeout(() => { latest.answered = true })
    }
    document.addEventListener('click', remember, true)
    return () => document.removeEventListener('click', remember, true)
  }, [])
  useLayoutEffect(() => {
    const last = tap.current
    if (!last) return
    let held: Element | undefined | null
    let frame = 0
    let frames = 0
    // A slow device takes a while to draw the next move: the time for a double tap begins when the new button is on the screen.
    let until = last.answered ? last.time + DOUBLE_TAP_MS : Infinity
    const release = () => { held?.removeAttribute('data-settling'); held = null }
    // Looked up again in every frame, because sheets slide in under the finger.
    const hold = () => {
      release()
      // Called once at the change and once before the new button is drawn; the third time it can be seen.
      if (++frames === 3 && until === Infinity) until = performance.now() + DOUBLE_TAP_MS
      if (performance.now() > until) return
      held = document.elementFromPoint(last.x, last.y)?.closest('button, a, input, select, label')
      held?.setAttribute('data-settling', '')
      frame = requestAnimationFrame(hold)
    }
    hold()
    return () => { cancelAnimationFrame(frame); release() }
  }, [moment])
}
