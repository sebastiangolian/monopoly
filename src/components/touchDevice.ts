/** True where a finger is the main way to point: phones and tablets, which also vibrate and share. */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}
