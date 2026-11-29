export type Player = {
  id: number
  name: string
  cash: number
  position: number
}

/** Rent a player could not fully pay; kept so a later bankruptcy flow can resolve it. */
export type Debt = {
  debtorId: number
  creditorId: number
  amount: number
}

export type Phase = 'roll' | 'decision' | 'endTurn'

export type GameState = {
  players: readonly Player[]
  current: number
  phase: Phase
  /** Space index -> id of the owning player. Absent = unowned. */
  owners: Readonly<Record<number, number>>
  debts: readonly Debt[]
  dice: readonly [number, number] | null
  message: string
}
