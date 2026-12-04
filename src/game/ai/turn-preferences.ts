export const COMPUTER_TURN_SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const

export type ComputerTurnSpeed = (typeof COMPUTER_TURN_SPEEDS)[number]

export const COMPUTER_TURN_SPEED_STORAGE_KEY = 'monopoly-computer-turn-speed'

export const COMPUTER_TURN_DELAYS: Record<ComputerTurnSpeed, number> = {
  slow: 1200,
  normal: 600,
  fast: 150,
  instant: 0,
}

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>

export function isComputerTurnSpeed(value: string | null | undefined): value is ComputerTurnSpeed {
  return COMPUTER_TURN_SPEEDS.some((speed) => speed === value)
}

export function readComputerTurnSpeed(storage?: PreferenceStorage): ComputerTurnSpeed {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const value = target?.getItem(COMPUTER_TURN_SPEED_STORAGE_KEY)
    return isComputerTurnSpeed(value) ? value : 'normal'
  } catch {
    return 'normal'
  }
}

export function getInitialComputerTurnSpeed(storage?: PreferenceStorage): ComputerTurnSpeed {
  return readComputerTurnSpeed(storage)
}

export function persistComputerTurnSpeed(speed: ComputerTurnSpeed, storage?: PreferenceStorage): void {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    target?.setItem(COMPUTER_TURN_SPEED_STORAGE_KEY, speed)
  } catch {
    // Speed selection remains usable when browser storage is disabled.
  }
}

export function getComputerTurnDelay(speed: ComputerTurnSpeed): number {
  return COMPUTER_TURN_DELAYS[speed]
}

/** Instant computer play deliberately skips waiting for visual token movement. */
export function shouldWaitForBoardMovement(speed: ComputerTurnSpeed): boolean {
  return speed !== 'instant'
}
