import { useEffect } from 'react'

/** The on-screen keyboard makes the page shorter in some browsers; the field that is being typed in stays in view. */
export function useInputInView() {
  useEffect(() => {
    const keepInView = () => {
      const active = document.activeElement
      if (active?.matches('input[type="text"], input[type="number"]')) active.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('resize', keepInView)
    return () => window.removeEventListener('resize', keepInView)
  }, [])
}
