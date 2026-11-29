export type Player = {
  id: number
  name: string
  cash: number
  position: number
  /** Token colour (CSS colour), distinct per player. */
  color: string
  /** Sent to Jail (by three doubles or Go To Jail). */
  inJail: boolean
  /** Failed doubles attempts made in the current Jail stay; reset on release. */
  jailAttempts: number
}

/** Rent a player could not fully pay; kept so a later bankruptcy flow can resolve it. */
export type Debt = {
  debtorId: number
  creditorId: number
  amount: number
}

/** `jail`: the active player starts their turn in Jail and must choose bail or a doubles attempt. */
export type Phase = 'jail' | 'roll' | 'decision' | 'endTurn'

export type GameState = {
  players: readonly Player[]
  current: number
  phase: Phase
  /** Space index -> id of the owning player. Absent = unowned. */
  owners: Readonly<Record<number, number>>
  debts: readonly Debt[]
  dice: readonly [number, number] | null
  /** Consecutive doubles rolled by the active player this turn. */
  doublesCount: number
  message: string
}
