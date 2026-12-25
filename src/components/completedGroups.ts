import { getEdition } from '../editions'
import type { PropertyGroup } from '../board/types'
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
