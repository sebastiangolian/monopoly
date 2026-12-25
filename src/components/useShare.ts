import { useState } from 'react'

/** Hands a text and a link to another app: through the share sheet of a phone, elsewhere through the clipboard. */
export function useShare(phone: boolean): [outcome: 'copied' | 'failed' | null, share: (text: string, url: string) => Promise<void>] {
  const [outcome, setOutcome] = useState<'copied' | 'failed' | null>(null)
  const share = async (text: string, url: string) => {
    setOutcome(null)
    if (phone && navigator.share) {
      try {
        await navigator.share({ text, url })
        return
      } catch (error) {
        // Closing the share sheet is a decision, not a failure; a second tap finds the sheet already open.
        if (error instanceof DOMException && (error.name === 'AbortError' || error.name === 'InvalidStateError')) return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      setOutcome('copied')
    } catch {
      setOutcome('failed')
    }
  }
  return [outcome, share]
}
