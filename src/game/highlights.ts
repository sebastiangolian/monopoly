import { calculateNetWorth } from './rules'
import type { GameState } from './state'
import { calculateGameStatistics } from './statistics'

/** A sentence to remember a finished game by. */
export type Highlight =
  | { kind: 'leader'; playerId: number; /** Ahead of everybody from this round to the end. */ round: number }
  | { kind: 'highestRent'; spaceIndex: number; debtorId: number; creditorId: number; amount: number }
  | { kind: 'bestSpace'; spaceIndex: number; rent: number }
  | { kind: 'mostVisited'; spaceIndex: number; visits: number }
  | { kind: 'doubles'; playerId: number; count: number }

/** Fewer than this happen in every game. */
const WORTH_TELLING = 3
/** GO and Jail: pieces come here without landing on them. */
const CORNERS_OF_PASSAGE = [0, 10]

/** The first entry with the highest count, unless the count is shared. */
function onlyHighest(counts: ReadonlyMap<number, number>): [number, number] | null {
  const [first, second] = [...counts].sort(([a, countA], [b, countB]) => countB - countA || a - b)
  return first && first[1] >= WORTH_TELLING && first[1] !== second?.[1] ? first : null
}

/** What stood out in a game. Pure, like the statistics; empty for a game whose history does not reach back to its start. */
export function getHighlights(state: GameState): Highlight[] {
  const events = state.events ?? []
  if (events[0]?.type !== 'gameStarted') return []
  const highlights: Highlight[] = []

  const winner = state.players.findIndex(({ id }) => id === state.winnerId)
  const worth = state.worthHistory && [...state.worthHistory, state.players.map(({ id }) => calculateNetWorth(state, id))]
  if (worth && winner >= 0) {
    // A game won on cash with an equal net worth has nobody who was ahead.
    const behind = worth.findLastIndex((round) => round.some((amount, seat) => seat !== winner && amount >= round[winner]))
    if (behind < worth.length - 1) highlights.push({ kind: 'leader', playerId: state.players[winner].id, round: Math.min(behind + 1, state.round ?? 1) || 1 })
  }

  const visits = new Map<number, number>()
  const doubles = new Map<number, number>()
  for (const event of events) {
    if (event.type === 'playerMoved' && !CORNERS_OF_PASSAGE.includes(event.to)) visits.set(event.to, (visits.get(event.to) ?? 0) + 1)
    if (event.type === 'diceRolled' && event.doubles && event.actorId !== null) doubles.set(event.actorId, (doubles.get(event.actorId) ?? 0) + 1)
  }
  const { bestSpace, highestRent } = calculateGameStatistics(state)
  if (highestRent) highlights.push({ kind: 'highestRent', ...highestRent })
  if (bestSpace) highlights.push({ kind: 'bestSpace', spaceIndex: bestSpace.index, rent: bestSpace.rent })
  const visited = onlyHighest(visits)
  if (visited) highlights.push({ kind: 'mostVisited', spaceIndex: visited[0], visits: visited[1] })
  const lucky = onlyHighest(doubles)
  if (lucky) highlights.push({ kind: 'doubles', playerId: lucky[0], count: lucky[1] })
  return highlights
}

/** Checks a highlight that was stored; `players` and `spaces` are how many of them there are. */
export function isHighlight(value: unknown, players: number, spaces: number): value is Highlight {
  if (typeof value !== 'object' || value === null) return false
  const { kind, ...rest } = value as Record<string, unknown>
  const below = (limit: number, ...fields: string[]) => fields.every((field) => Number.isSafeInteger(rest[field]) && (rest[field] as number) >= 0 && (rest[field] as number) < limit)
  const amounts = (...fields: string[]) => below(Infinity, ...fields)
  switch (kind) {
    case 'leader': return below(players, 'playerId') && amounts('round')
    case 'highestRent': return below(spaces, 'spaceIndex') && below(players, 'debtorId', 'creditorId') && amounts('amount')
    case 'bestSpace': return below(spaces, 'spaceIndex') && amounts('rent')
    case 'mostVisited': return below(spaces, 'spaceIndex') && amounts('visits')
    case 'doubles': return below(players, 'playerId') && amounts('count')
    default: return false
  }
}
