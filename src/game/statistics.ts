import type { GameState } from './state'

export type PlayerStatistics = {
  playerId: number
  rentCollected: number
  rentPaid: number
  /** Spaces bought from the bank, directly or at auction. */
  propertiesBought: number
  /** Houses and hotels built. */
  buildingsBuilt: number
  jailVisits: number
}

export type GameStatistics = {
  players: PlayerStatistics[]
  /** The space that earned the most rent; the first in board order on a tie, null when no rent was paid. */
  bestSpace: { index: number; rent: number } | null
  /** The most that was paid for one visit, also when a part of it had to be raised first. */
  highestRent: { spaceIndex: number; debtorId: number; creditorId: number; amount: number } | null
}

/** Summarise the game's event history. Pure: the numbers are never stored separately. */
export function calculateGameStatistics(state: GameState): GameStatistics {
  const byPlayer = new Map<number, PlayerStatistics>(state.players.map(({ id }) => [id, {
    playerId: id, rentCollected: 0, rentPaid: 0, propertiesBought: 0, buildingsBuilt: 0, jailVisits: 0,
  }]))
  const rentBySpace = new Map<number, number>()
  let visit: GameStatistics['highestRent'] = null
  let highestRent: GameStatistics['highestRent'] = null
  const addRent = (spaceIndex: number, debtorId: number, creditorId: number, amount: number) => {
    const creditor = byPlayer.get(creditorId)
    const debtor = byPlayer.get(debtorId)
    if (creditor) creditor.rentCollected += amount
    if (debtor) debtor.rentPaid += amount
    rentBySpace.set(spaceIndex, (rentBySpace.get(spaceIndex) ?? 0) + amount)
    visit = { spaceIndex, debtorId, creditorId, amount: (visit?.amount ?? 0) + amount }
    if (visit.amount > (highestRent?.amount ?? 0)) highestRent = visit
  }

  // Rent that was only partly paid; the rest follows as a settled debt, or never after a bankruptcy.
  let unpaidRent: { spaceIndex: number; debtorId: number; creditorId: number } | null = null

  for (const event of state.events ?? []) {
    const actor = event.actorId === null ? undefined : byPlayer.get(event.actorId)
    switch (event.type) {
      case 'rentPaid':
        visit = null
        addRent(event.propertyIndex, event.debtorId, event.creditorId, event.paid)
        unpaidRent = event.unpaid > 0
          ? { spaceIndex: event.propertyIndex, debtorId: event.debtorId, creditorId: event.creditorId }
          : null
        break
      case 'debt':
        if (event.action === 'settled') {
          if (unpaidRent && unpaidRent.debtorId === event.debtorId && unpaidRent.creditorId === event.creditorId) {
            addRent(unpaidRent.spaceIndex, event.debtorId, unpaidRent.creditorId, event.paid ?? event.amount)
          }
          unpaidRent = null
        }
        break
      case 'bankruptcy':
        unpaidRent = null
        break
      case 'propertyPurchased':
        if (actor) actor.propertiesBought += 1
        break
      case 'auction': {
        const winner = event.action === 'won' && event.bidderId !== undefined ? byPlayer.get(event.bidderId) : undefined
        if (winner) winner.propertiesBought += 1
        break
      }
      case 'buildingChanged':
        if (actor && event.action !== 'soldBuilding') actor.buildingsBuilt += 1
        break
      case 'jail':
        if (actor && event.action === 'sent') actor.jailVisits += 1
        break
    }
  }

  const bestSpace = [...rentBySpace]
    .filter(([, rent]) => rent > 0)
    .sort(([indexA, rentA], [indexB, rentB]) => rentB - rentA || indexA - indexB)
    .map(([index, rent]) => ({ index, rent }))[0] ?? null

  return { players: state.players.map(({ id }) => byPlayer.get(id)!), bestSpace, highestRent }
}
