import { LANGUAGES } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'

/**
 * Names of the computer players by seat. "Computer 2", "Computer 3" and "Computer 4" were cut to
 * the same letters on a phone; these are whole on every screen and differ from the first letter.
 */
const COMPUTER_NAMES = ['Ada', 'Leo', 'Mia', 'Tom'] as const

export function getComputerName(seat: number): string {
  return COMPUTER_NAMES[seat % COMPUTER_NAMES.length]
}

/** True for a name the game gave, also for the numbered names of earlier versions in any language. */
export function isGeneratedComputerName(name: string, seat: number): boolean {
  return name === getComputerName(seat) || LANGUAGES.some((language) => name === interpolate(getUi(language).computerName, { number: seat + 1 }))
}
