import { useEffect, useRef, type RefObject } from 'react'

/**
 * Phones: the button that was pressed goes away with every step of a turn. Without this the focus falls
 * back to the start of the page, and a player with a keyboard or a screen reader has to look for the
 * next step again. It goes to the next action, and waits on the action bar while computers play.
 */
export function useKeepFocus(phone: boolean, panelRef: RefObject<HTMLElement | null>, barRef: RefObject<HTMLElement | null>) {
  const lastRef = useRef<Element | null>(null)

  useEffect(() => {
    if (!phone) return
    const remember = (event: FocusEvent) => { if (event.target instanceof Element) lastRef.current = event.target }
    document.addEventListener('focusin', remember)
    return () => document.removeEventListener('focusin', remember)
  }, [phone])

  // After every render: any of them may have removed the focused button or brought the next one.
  useEffect(() => {
    const bar = barRef.current
    if (!phone || !bar) return
    const active = document.activeElement
    // A tap on an empty place also leaves the focus nowhere, but then the last button is still there.
    const lost = active === document.body && !(lastRef.current?.isConnected && lastRef.current.checkVisibility({ visibilityProperty: true }))
    if (!lost && active !== panelRef.current && active !== bar) return
    // An open sheet or card keeps the focus inside itself.
    if (Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')).some((dialog) => dialog.checkVisibility())) return
    const next = bar.querySelector<HTMLElement>('.mobile-action-bar__actions > button:not(:disabled):not(.mobile-action-bar__secondary)')
    const target = next ?? bar
    if (target !== active) target.focus({ preventScroll: true })
  })
}
