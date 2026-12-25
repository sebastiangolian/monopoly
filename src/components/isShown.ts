/** Whether an element can be seen. Safari knows `checkVisibility` only since 17.4. */
export function isShown(element: Element): boolean {
  if (typeof element.checkVisibility === 'function') return element.checkVisibility({ visibilityProperty: true })
  return element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible'
}
