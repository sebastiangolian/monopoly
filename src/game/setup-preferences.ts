import { readHeadStart } from './headStart'
import { readHouseRules, type HouseRule } from './houseRules'
import { DEFAULT_EDITION_ID, isEditionId } from '../editions'
import { piecesOfSeats } from './pieces'
import { isTimeLimit, type TimeLimit } from './playTime'
import { MAX_PLAYERS, MIN_PLAYERS, ROUND_LIMITS, type RoundLimit } from './rules'
import type { ComputerDifficulty, PlayerController } from './state'

export const LAST_SETUP_STORAGE_KEY = 'monopoly-last-setup'

/** Same limit as the name field on the new game screen. */
const MAX_NAME_LENGTH = 20

/** The choices made on the new game screen, one array entry per seat. */
export type GameSetup = {
  names: string[]
  controllers: PlayerController[]
  difficulties: (ComputerDifficulty | null)[]
  /** The playing piece of every seat, all different. */
  pieces: number[]
  count: number
  editionId: string
  /** Number of rounds to play; null plays until one player is left. */
  roundLimit: RoundLimit
  /** Minutes to play instead of a number of rounds. */
  timeLimit: TimeLimit
  houseRules: HouseRule[]
  /** The seats that start with more cash. */
  headStart: number[]
}

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>

export function defaultSetup(): GameSetup {
  return { names: [], controllers: [], difficulties: [], pieces: piecesOfSeats(), count: MIN_PLAYERS, editionId: DEFAULT_EDITION_ID, roundLimit: null, timeLimit: null, houseRules: [], headStart: [] }
}

function isSeatArray(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.length >= MIN_PLAYERS && value.length <= MAX_PLAYERS
}

/** Accept only a complete setup that the new game screen could have produced. */
function parseSetup(value: unknown): GameSetup | null {
  if (typeof value !== 'object' || value === null) return null
  const { names, controllers, difficulties, pieces, editionId, roundLimit = null, timeLimit = null, houseRules, headStart } = value as Record<string, unknown>
  if (!isSeatArray(names) || !isSeatArray(controllers) || !isSeatArray(difficulties)) return null
  if (controllers.length !== names.length || difficulties.length !== names.length) return null
  if (!names.every((name) => typeof name === 'string' && name.length <= MAX_NAME_LENGTH)) return null
  if (!controllers.every((controller) => controller === 'human' || controller === 'computer')) return null
  if (!difficulties.every((difficulty) => difficulty === null || difficulty === 'easy' || difficulty === 'normal' || difficulty === 'hard')) return null
  if (!isEditionId(editionId)) return null
  if (!ROUND_LIMITS.some((limit) => limit === roundLimit) || !isTimeLimit(timeLimit)) return null
  return {
    names: names as string[],
    controllers: controllers as PlayerController[],
    difficulties: difficulties as (ComputerDifficulty | null)[],
    // A setup from before the choice of pieces has none.
    pieces: piecesOfSeats(Array.isArray(pieces) ? pieces : []),
    count: names.length,
    editionId,
    roundLimit: roundLimit as RoundLimit,
    timeLimit,
    houseRules: readHouseRules(houseRules),
    headStart: readHeadStart(headStart, names.length),
  }
}

/** The last started setup on this device, or the defaults when there is none or it is unusable. */
export function readLastSetup(storage?: PreferenceStorage): GameSetup {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const raw = target?.getItem(LAST_SETUP_STORAGE_KEY)
    return (raw ? parseSetup(JSON.parse(raw)) : null) ?? defaultSetup()
  } catch {
    return defaultSetup()
  }
}

export function persistLastSetup(setup: GameSetup, storage?: PreferenceStorage): void {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    // The form keeps an entry for every seat, also for those without a player.
    const seats = <T>(all: readonly T[]) => all.slice(0, setup.count)
    target?.setItem(LAST_SETUP_STORAGE_KEY, JSON.stringify({ ...setup, names: seats(setup.names), controllers: seats(setup.controllers), difficulties: seats(setup.difficulties) }))
  } catch {
    // The new game screen stays usable when browser storage is disabled.
  }
}
