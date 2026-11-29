export type PropertyGroup =
  | 'brown'
  | 'lightBlue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkBlue'

export type CornerKind = 'go' | 'jail' | 'freeParking' | 'goToJail'

export type BoardSpace =
  | { type: 'corner'; name: string; kind: CornerKind }
  | { type: 'property'; name: string; group: PropertyGroup; price: number }
  | { type: 'railroad'; name: string; price: number }
  | { type: 'utility'; name: string; price: number; icon: string }
  | { type: 'tax'; name: string; amount: number }
  | { type: 'card'; name: string; deck: 'chance' | 'communityChest' }
