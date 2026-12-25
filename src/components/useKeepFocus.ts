import { useEffect, useRef, type RefObject } from 'react'
import { isShown } from './isShown'

/** A key pressed this soon after the focus moved was meant for the button before. */
const SETTLE_MS = 500

/**
 * Phones: the button that was pressed goes away with every step of a turn. Without this the focus falls
 * back to the start of the page, and a player with a keyboard or a screen reader has to look for the
 * next step again. It goes to the next action, and waits on the action bar while computers play. A
 * player who is busy in another tab, building houses for example, stays in that tab.
 */
export function useKeepFocus(phone: boolean, panelRef: RefObject<HTMLElement | null>, barRef: RefObject<HTMLElement | null>) {
  const lastRef = useRef<Element | null>(null)
  const lastTabRef = useRef<HTMLElement | null>(null)
  const movedRef = useRef<{ to: HTMLElement; time: number } | null>(null)

  useEffect(() => {
    if (!phone) return
    const remember = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return
      lastRef.current = event.target
      lastTabRef.current = event.target.closest<HTMLElement>('[data-mobile-tab]:not([data-mobile-tab="game"])')
    }
    // A key that is held down, or pressed twice, must not also take the step that follows.
    const holdBack = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      const button = event.target instanceof Element ? event.target.closest('button') : null
      if (!button || !panelRef.current?.contains(button)) return
      // Only the button the focus came to by itself; one the player went to is meant.
      const early = movedRef.current?.to === button && performance.now() - movedRef.current.time < SETTLE_MS
      if (event.repeat || early) event.preventDefault()
    }
    document.addEventListener('focusin', remember)
    document.addEventListener('keydown', holdBack, true)
    return () => {
      document.removeEventListener('focusin', remember)
      document.removeEventListener('keydown', holdBack, true)
    }
  }, [phone, panelRef])

  // After every render: any of them may have removed the focused button or brought the next one.
  useEffect(() => {
    const bar = barRef.current
    const panel = panelRef.current
    if (!phone || !bar) return
    const active = document.activeElement
    // The browser takes the focus from a hidden sheet only later.
    const hidden = active !== document.body && active instanceof HTMLElement && !isShown(active)
    // A tap on an empty place also leaves the focus nowhere, but then the last button is still there.
    const lost = hidden || (active === document.body && !(lastRef.current?.isConnected && isShown(lastRef.current)))
    if (!lost && active !== panel && active !== bar) return
    // An open sheet or card keeps the focus inside itself.
    if (Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')).some(isShown)) return
    if (lost) {
      // "Properties" in the debt sheet opens a tab; everything else that got lost belongs to the tab it was in.
      const tab = hidden && active.closest('[data-game-sheet]')
        ? Array.from(panel?.querySelectorAll<HTMLElement>('[data-mobile-tab]:not([data-mobile-tab="game"])') ?? []).find(isShown)
        : lastTabRef.current
      if (tab?.isConnected && isShown(tab)) {
        tab.focus({ preventScroll: true })
        return
      }
    }
    const next = bar.querySelector<HTMLElement>('.mobile-action-bar__actions > button:not(:disabled):not(.mobile-action-bar__secondary)')
    const target = next ?? bar
    if (target === active) return
    movedRef.current = { to: target, time: performance.now() }
    target.focus({ preventScroll: true })
  })
}
