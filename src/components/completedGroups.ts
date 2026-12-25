import { getEdition } from '../editions'
import type { PropertyGroup } from '../board/types'
import type { GameEvent } from '../game/events'
import type { GameState, TradeAssets } from '../game/state'

export type CompletedGroup = { playerId: number; group: PropertyGroup }

/** The colour groups that somebody owns whole only after this trade, in board order. */
export function completedGroups(game: GameState, trade: { proposerId: number; recipientId: number; offer: Pick<TradeAssets, 'properties'>; request: Pick<TradeAssets, 'properties'> }): CompletedGroup[] {
  const after: Record<number, number> = { ...game.owners }
  for (const index of trade.offer.properties) after[index] = trade.recipientId
  for (const index of trade.request.properties) after[index] = trade.proposerId
  const streets = new Map<PropertyGroup, number[]>()
  getEdition(game.editionId).spaces.forEach(({ space }, index) => {
    if (space.type === 'property') streets.set(space.group, [...(streets.get(space.group) ?? []), index])
  })
  const owner = (owners: Readonly<Record<number, number>>, indexes: number[]) => indexes.every((index) => owners[index] === owners[indexes[0]]) ? owners[indexes[0]] : undefined
  return [...streets].flatMap(([group, indexes]) => {
    const playerId = owner(after, indexes)
    return playerId !== undefined && owner(game.owners, indexes) !== playerId ? [{ playerId, group }] : []
  })
}

/**
 * The colours that became whole, by the event that did it. Of several events that brought streets of
 * a colour, only the last one completed it.
 */
export function completionsByEvent(events: readonly GameEvent[], game: GameState): Map<number, CompletedGroup[]> {
  const found = new Set<PropertyGroup>()
  const completions = new Map<number, CompletedGroup[]>()
  for (let index = events.length - 1; index >= 0; index--) {
    const groups = groupsCompletedBy(events[index], game).filter(({ group }) => !found.has(group))
    if (groups.length === 0) continue
    groups.forEach(({ group }) => found.add(group))
    completions.set(events[index].id, groups)
  }
  return completions
}

/**
 * The colour groups that became whole with this event, going by who owns what now, so it is meant for
 * events that have just happened. Whoever got a street did not own its whole colour before.
 */
export function groupsCompletedBy(event: GameEvent, game: GameState): CompletedGroup[] {
  const received: [playerId: number | null | undefined, streets: readonly number[]][] =
    event.type === 'propertyPurchased' ? [[event.actorId, [event.propertyIndex]]]
    : event.type === 'auction' && event.action === 'won' ? [[event.bidderId, [event.propertyIndex]]]
    : event.type === 'bankruptcy' ? [[event.creditorId, event.propertyIndices]]
    : event.type === 'trade' && event.action === 'accepted' ? [[event.recipientId, event.offer?.properties ?? []], [event.proposerId, event.request?.properties ?? []]]
    : []
  const board = getEdition(game.editionId).spaces.map(({ space }) => space)
  const found = new Map<PropertyGroup, CompletedGroup>()
  for (const [playerId, streets] of received) for (const index of streets) {
    const street = board[index]
    if (street?.type !== 'property' || playerId === null || playerId === undefined) continue
    if (board.every((space, other) => space.type !== 'property' || space.group !== street.group || game.owners[other] === playerId)) found.set(street.group, { playerId, group: street.group })
  }
  return [...found.values()]
}
