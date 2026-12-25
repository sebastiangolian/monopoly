import { LANGUAGES } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import type { PlayerController } from '../game/state'

/**
 * Names of the computer players by seat. "Computer 2", "Computer 3" and so on were cut to
 * the same letters on a phone; these are whole on every screen and differ from the first letter.
 */
const COMPUTER_NAMES = ['Ada', 'Leo', 'Mia', 'Tom', 'Zoe', 'Ben'] as const

export function getComputerName(seat: number): string {
  return COMPUTER_NAMES[seat % COMPUTER_NAMES.length]
}

/** A person may have the name of a computer; the computer then takes a free one, so that everybody can be told apart. */
export function withDistinctComputerNames(names: readonly string[], controllers: readonly PlayerController[]): string[] {
  const same = (left: string, right: string) => left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase()
  return names.reduce<string[]>((result, name, seat) => {
    const others = [...result, ...names.slice(seat + 1)]
    const taken = controllers[seat] === 'computer' && isGeneratedComputerName(name, seat) && others.some((other) => same(other, name))
    return [...result, taken ? COMPUTER_NAMES.find((candidate) => !others.some((other) => same(other, candidate))) ?? name : name]
  }, [])
}

/** True for a name the game gave, also for the numbered names of earlier versions in any language. */
export function isGeneratedComputerName(name: string, seat: number): boolean {
  return name === getComputerName(seat) || LANGUAGES.some((language) => name === interpolate(getUi(language).computerName, { number: seat + 1 }))
}
