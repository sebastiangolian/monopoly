import type { GameEvent } from '../game/events'
import type { GameState } from '../game/state'
import { completionsByEvent, type CompletedGroup } from './completedGroups'

export type TurnRecapEntry = {
  playerId: number
  event: GameEvent
  /** What was paid in the end, also when the player had to raise the money first. */
  paid?: number
  /** The colours this player owns whole because of the event. */
  colours?: CompletedGroup[]
  /** Left out where the table has no room for more than three lines. */
  extra?: true
}

/** One line of each other player, in a game with six. */
const MAX_LINES = 5
/** So many fit on every table. */
const LINES_EVERYWHERE = 3

type Turn = { playerId: number | null; events: GameEvent[] }

/** How much an event tells about a turn; 0 is not worth a line. */
function weight(event: GameEvent): number {
  switch (event.type) {
    case 'bankruptcy': return 9
    case 'auction': return event.action === 'won' ? 8 : 0
    case 'trade': return event.action === 'accepted' ? 8 : 0
    case 'rentPaid':
    case 'propertyPurchased': return 7
    case 'buildingChanged': return 6
    case 'jail': return event.action === 'sent' ? 6 : 3
    case 'taxPaid': return 5
    // A card that makes the players pay each other is one line: the card.
    case 'payment': return event.creditorId === null ? 5 : 0
    case 'rentWaived':
    case 'propertyFinancing':
    case 'cardDrawn':
    case 'cashCollected': return 4
    case 'playerMoved': return 1
    default: return 0
  }
}

/** The player an event is about, which is not always the one whose turn it is. */
function subject(event: GameEvent): number | null {
  switch (event.type) {
    case 'bankruptcy':
    case 'rentPaid':
    case 'payment': return event.debtorId
    case 'auction': return event.bidderId ?? null
    // Whoever got streets; a trade for cash alone is about the one who sold them.
    case 'trade': return event.request?.properties.length ? event.proposerId : event.recipientId
    default: return event.actorId
  }
}

/** The history cut into turns. A bankruptcy passes the turn on without an event of its own. */
function splitTurns(game: GameState, events: readonly GameEvent[]): Turn[] {
  const seats = game.players.map((player) => player.id)
  const bankrupt = new Set<number>()
  const turns: Turn[] = [{ playerId: events[0]?.type === 'gameStarted' ? events[0].opening?.playerId ?? seats[0] : null, events: [] }]
  for (const event of events) {
    const turn = turns[turns.length - 1]
    if (event.type === 'turnEnded') {
      turns.push({ playerId: event.nextPlayerId, events: [] })
      continue
    }
    turn.events.push(event)
    if (event.type !== 'bankruptcy') continue
    bankrupt.add(event.debtorId)
    if (event.debtorId !== turn.playerId) continue
    const seat = seats.indexOf(event.debtorId)
    const next = seats.map((_, offset) => seats[(seat + offset + 1) % seats.length]).find((id) => !bankrupt.has(id))
    turns.push({ playerId: next ?? null, events: [] })
  }
  return turns
}

/**
 * What the others did since the current player's last turn, one entry per turn or whole colour, oldest first.
 * Only until the person rolls: later their own moves matter more.
 */
export function getTurnRecap(game: GameState): TurnRecapEntry[] {
  const current = game.players[game.current]
  if (!current || current.controller === 'computer' || (game.phase !== 'roll' && game.phase !== 'jail')) return []
  const turns = splitTurns(game, game.events ?? [])
  const own = turns.pop()
  if (!own || own.playerId !== current.id || own.events.some((event) => event.type === 'diceRolled')) return []

  const completions = completionsByEvent(turns.flatMap(({ events }) => events), game)
  // Nothing a player can do matters more to the others than a whole colour.
  const importance = (event: GameEvent) => completions.has(event.id) ? 10 : weight(event)
  const recap: TurnRecapEntry[] = []
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const { playerId, events } = turns[index]
    if (playerId === null || playerId === current.id) break
    const best = events.reduce<GameEvent | null>((found, event) => (importance(event) > 0 && importance(event) >= (found ? importance(found) : 0) ? event : found), null)
    if (!best) continue
    // Every whole colour is told: the auctions after a bankruptcy can complete several in one turn.
    const told = completions.has(best.id) ? events.filter((event) => completions.has(event.id)) : [best]
    recap.unshift(...told.flatMap((event): TurnRecapEntry[] => {
      const about = subject(event)
      if (about === null) return []
      const paid = event.type === 'rentPaid' || event.type === 'taxPaid' || event.type === 'payment'
        ? events.some((later) => later.type === 'debt' && later.action === 'settled' && later.id > event.id && later.debtorId === about) ? event.amount : event.paid
        : undefined
      // A swap can give both sides a whole colour; the other one gets a line as well.
      const colours = completions.get(event.id) ?? []
      const others = new Set(colours.map((completed) => completed.playerId).filter((id) => id !== about && id !== current.id))
      const coloursOf = (id: number) => colours.filter((completed) => completed.playerId === id)
      return [{ playerId: about, event, paid, colours: coloursOf(about) }, ...[...others].map((id) => ({ playerId: id, event, colours: coloursOf(id) }))]
    }))
  }
  // What matters least to the current player goes first, of equals the oldest.
  const byImportance = recap.map((entry, index) => ({ entry, index })).sort((a, b) => importance(b.entry.event) - importance(a.entry.event) || b.index - a.index).map(({ entry }) => entry)
  return recap.filter((entry) => byImportance.indexOf(entry) < MAX_LINES)
    .map((entry) => byImportance.indexOf(entry) < LINES_EVERYWHERE ? entry : { ...entry, extra: true })
}
