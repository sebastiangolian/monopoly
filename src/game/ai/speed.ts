export const COMPUTER_TURN_SPEED_STORAGE_KEY = 'monopoly-computer-turn-speed'

export const COMPUTER_TURN_SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const
export type ComputerTurnSpeed = typeof COMPUTER_TURN_SPEEDS[number]

export const DEFAULT_COMPUTER_TURN_SPEED: ComputerTurnSpeed = 'normal'

const COMPUTER_TURN_DELAYS: Record<ComputerTurnSpeed, number> = {
  slow: 900,
  normal: 350,
  fast: 100,
  instant: 0,
}

type SpeedStorage = Pick<Storage, 'getItem' | 'setItem'>

function getStorage(storage?: SpeedStorage): SpeedStorage | undefined {
  try {
    return storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
  } catch {
    return undefined
  }
}

/** Read the device preference, falling back safely for missing or invalid values. */
export function readComputerTurnSpeed(storage?: SpeedStorage): ComputerTurnSpeed {
  try {
    const value = getStorage(storage)?.getItem(COMPUTER_TURN_SPEED_STORAGE_KEY)
    return COMPUTER_TURN_SPEEDS.find((speed) => speed === value) ?? DEFAULT_COMPUTER_TURN_SPEED
  } catch {
    return DEFAULT_COMPUTER_TURN_SPEED
  }
}

/** Persist the selected device preference without making storage availability mandatory. */
export function persistComputerTurnSpeed(speed: ComputerTurnSpeed, storage?: SpeedStorage): void {
  if (!COMPUTER_TURN_SPEEDS.includes(speed)) return
  try {
    getStorage(storage)?.setItem(COMPUTER_TURN_SPEED_STORAGE_KEY, speed)
  } catch {
    // Speed selection remains usable when browser storage is disabled.
  }
}

/** Delay before the next computer transition for the selected speed. */
export function getComputerTurnDelayMs(speed: ComputerTurnSpeed): number {
  return COMPUTER_TURN_DELAYS[speed]
}
