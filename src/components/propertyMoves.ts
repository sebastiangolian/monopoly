import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { buildHotel, buildHouse, buildOnGroup, missingMoney, mortgageProperty, sellBuilding, sellColour, unmortgageProperty } from '../game/rules'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { sellColourTexts } from '../i18n/sellColour'
import { getUi, interpolate } from '../i18n/ui'

/** Applies one of the game's own transitions to the current game. */
export type ChangeGame = (change: (game: GameState) => GameState) => void

type PropertyMove = { key: string; label: string; change: (game: GameState) => GameState }

/** Streets do not change hands while their colour group has buildings. */
export function isGroupBuiltUp(game: GameState, index: number): boolean {
  const board = getEdition(game.editionId).spaces
  const street = board[index]?.space
  return street?.type === 'property' && board.some(({ space }, other) =>
    space.type === 'property' && space.group === street.group && Object.hasOwn(game.buildings, other))
}

/** True when one player has every street of this street's colour. */
export function ownsWholeColour(game: GameState, index: number): boolean {
  const board = getEdition(game.editionId).spaces
  const street = board[index]?.space
  return street?.type === 'property' && game.owners[index] !== undefined && board.every(({ space }, other) =>
    space.type !== 'property' || space.group !== street.group || game.owners[other] === game.owners[index])
}

/** True when the acting person can offer another player a trade for this property. */
export function canAskForProperty(game: GameState, index: number): boolean {
  if (!['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) || game.trade) return false
  const actorId = game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id
  const actor = game.players.find((player) => player.id === actorId)
  const owner = game.players.find((player) => player.id === game.owners[index])
  return actor?.controller === 'human' && owner !== undefined && owner.id !== actor.id && !owner.bankrupt && !isGroupBuiltUp(game, index)
}

/** What the acting person may do with a property now. The rules decide: a move they refuse returns the same game. */
export function getPropertyMoves(game: GameState, index: number, language: Language): PropertyMove[] {
  const ui = getUi(language)
  const actorId = game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id
  const actor = game.players.find((player) => player.id === actorId)
  if (!actor || actor.controller === 'computer' || game.owners[index] !== actor.id) return []
  const edition = getEdition(game.editionId)
  const candidates: Array<[key: string, label: (amount: string) => string, change: (state: GameState) => GameState]> = [
    ['build-house', (amount) => interpolate(ui.panel.buildHouseWithCost, { amount }), (state) => buildHouse(state, index)],
    ['build-hotel', (amount) => interpolate(ui.panel.buildHotelWithCost, { amount }), (state) => buildHotel(state, index)],
    ['unmortgage', (amount) => interpolate(ui.panel.unmortgageAction, { amount }), (state) => unmortgageProperty(state, index)],
    ['mortgage', (amount) => `${ui.panel.mortgage} — ${amount}`, (state) => mortgageProperty(state, index)],
  ]
  // Like in the Properties tab, buildings are sold only to pay a debt or what is missing for a purchase or bail.
  if (sellsBuildings(game)) candidates.push(['sell', (amount) => interpolate(ui.panel.sellBuildingWithCost, { amount }), (state) => sellBuilding(state, index)])
  const moves = candidates.flatMap(([key, label, change]) => {
    const next = change(game)
    if (next === game) return []
    const cash = next.players.find((player) => player.id === actor.id)!.cash
    return [{ key, label: label(formatCurrency(Math.abs(cash - actor.cash), edition, language)), change }]
  })
  const sale = getGroupSale(game, index, language)
  return sale ? [...moves, sale] : moves
}

/** Selling costs half the price of a building, so it is offered only where money is missing. */
export function sellsBuildings(game: GameState): boolean {
  return game.phase === 'debt' || missingMoney(game) !== null
}

/** Selling every building of a colour with one tap; null when there is a single one, which has its own button. */
export function getGroupSale(game: GameState, index: number, language: Language): PropertyMove | null {
  const actorId = game.phase === 'debt' ? game.debt?.debtorId : game.players[game.current]?.id
  const cash = (state: GameState) => state.players.find((player) => player.id === actorId)?.cash ?? 0
  const next = sellsBuildings(game) ? sellColour(game, index) : game
  const sold = (next.events ?? []).slice(game.events?.length ?? 0)
  // The only house of the colour has a button of its own.
  if (sold.length === 0 || (sold.length === 1 && sold[0].type === 'buildingChanged' && sold[0].previousLevel === 1)) return null
  const amount = formatCurrency(cash(next) - cash(game), getEdition(game.editionId), language)
  return { key: 'sell-group', label: interpolate(sellColourTexts[language], { amount }), change: (state) => sellColour(state, index) }
}

/** Building on a whole colour with one tap; null when it would be a single building, which has its own button. */
export function getGroupMove(game: GameState, index: number, language: Language): PropertyMove | null {
  const ui = getUi(language)
  const player = game.players[game.current]
  if (!player || player.controller === 'computer' || game.owners[index] !== player.id) return null
  const next = buildOnGroup(game, index)
  const built = Object.keys(next.buildings).filter((street) => next.buildings[Number(street)] !== game.buildings[Number(street)])
  if (built.length < 2) return null
  const amount = formatCurrency(player.cash - next.players[game.current].cash, getEdition(game.editionId), language)
  const text = next.buildings[Number(built[0])] === 'hotel' ? ui.panel.buildHotels : ui.panel.buildHouses
  return { key: 'build-group', label: interpolate(text, { count: built.length, amount }), change: (state) => buildOnGroup(state, index) }
}
