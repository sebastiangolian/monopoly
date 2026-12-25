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

/** What was paid for one visit in the end. */
export type PaidRent = { spaceIndex: number; debtorId: number; creditorId: number; amount: number }

export type GameStatistics = {
  players: PlayerStatistics[]
  /** The space that earned the most rent; the first in board order on a tie, null when no rent was paid. */
  bestSpace: { index: number; rent: number } | null
  /** The most that was paid for one visit, also when a part of it had to be raised first. */
  highestRent: PaidRent | null
}

/** The rent of every visit, with the part that the player had to raise first; what a bankrupt player still owed is not in it. */
function getPaidRents(state: GameState): PaidRent[] {
  const rents: PaidRent[] = []
  // Rent that was only partly paid; the rest follows as a settled debt, or never after a bankruptcy.
  let owed: PaidRent | null = null
  for (const event of state.events ?? []) {
    if (event.type === 'rentPaid') {
      const rent = { spaceIndex: event.propertyIndex, debtorId: event.debtorId, creditorId: event.creditorId, amount: event.paid }
      rents.push(rent)
      owed = event.unpaid > 0 ? rent : null
    } else if (event.type === 'debt' && event.action === 'settled') {
      if (owed && owed.debtorId === event.debtorId && owed.creditorId === event.creditorId) owed.amount += event.paid ?? event.amount
      owed = null
    } else if (event.type === 'bankruptcy') owed = null
  }
  return rents
}

/** The rent a space has brought its present owner so far; null when nobody owns it or the log does not reach back to the start. */
export function getRentEarned(state: GameState, spaceIndex: number): number | null {
  const ownerId = state.owners[spaceIndex]
  if (ownerId === undefined || state.events?.[0]?.type !== 'gameStarted') return null
  return getPaidRents(state).reduce((sum, rent) => rent.spaceIndex === spaceIndex && rent.creditorId === ownerId ? sum + rent.amount : sum, 0)
}

/** Summarise the game's event history. Pure: the numbers are never stored separately. */
export function calculateGameStatistics(state: GameState): GameStatistics {
  const byPlayer = new Map<number, PlayerStatistics>(state.players.map(({ id }) => [id, {
    playerId: id, rentCollected: 0, rentPaid: 0, propertiesBought: 0, buildingsBuilt: 0, jailVisits: 0,
  }]))
  const rentBySpace = new Map<number, number>()
  let highestRent: PaidRent | null = null
  for (const rent of getPaidRents(state)) {
    const [creditor, debtor] = [byPlayer.get(rent.creditorId), byPlayer.get(rent.debtorId)]
    if (creditor) creditor.rentCollected += rent.amount
    if (debtor) debtor.rentPaid += rent.amount
    rentBySpace.set(rent.spaceIndex, (rentBySpace.get(rent.spaceIndex) ?? 0) + rent.amount)
    if (rent.amount > (highestRent?.amount ?? 0)) highestRent = rent
  }

  for (const event of state.events ?? []) {
    const actor = event.actorId === null ? undefined : byPlayer.get(event.actorId)
    switch (event.type) {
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
