import type { GameEvent } from '../game/events'

const STORAGE_KEY = 'monopoly-vibration'

export function readVibration(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

export function persistVibration(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // The preference still works for this session when storage is unavailable.
  }
}

/** Milliseconds on, off, on…: short ticks, so a turn never buzzes. */
export const DICE_VIBRATION: readonly number[] = [12, 50, 12, 70, 18]

/** What the phone does for the most important of the new events; null when none is worth it. */
export function getVibration(events: readonly GameEvent[]): readonly number[] | null {
  const has = (test: (event: GameEvent) => boolean) => events.some(test)
  if (has((event) => event.type === 'gameWon')) return [60, 60, 60, 60, 160]
  if (has((event) => event.type === 'bankruptcy' || (event.type === 'jail' && event.action === 'sent'))) return [140]
  if (has((event) => event.type === 'rentPaid' || event.type === 'taxPaid' || event.type === 'debt' || event.type === 'payment')) return [45]
  if (has((event) => event.type === 'cardDrawn')) return [15, 40, 15]
  if (has((event) => event.type === 'propertyPurchased' || (event.type === 'auction' && event.action === 'won')
    || (event.type === 'buildingChanged' && event.action !== 'soldBuilding'))) return [25]
  if (has((event) => event.type === 'turnEnded')) return [18]
  return null
}
