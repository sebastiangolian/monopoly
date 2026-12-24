import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { buildHotel, buildHouse, mortgageProperty, sellBuilding, unmortgageProperty } from '../game/rules'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'

/** Applies one of the game's own transitions to the current game. */
export type ChangeGame = (change: (game: GameState) => GameState) => void

type PropertyMove = { key: string; label: string; change: (game: GameState) => GameState }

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
  // Like in the Properties tab, buildings are sold only to pay a debt.
  if (game.phase === 'debt') candidates.push(['sell', (amount) => interpolate(ui.panel.sellBuildingWithCost, { amount }), (state) => sellBuilding(state, index)])
  return candidates.flatMap(([key, label, change]) => {
    const next = change(game)
    if (next === game) return []
    const cash = next.players.find((player) => player.id === actor.id)!.cash
    return [{ key, label: label(formatCurrency(Math.abs(cash - actor.cash), edition, language)), change }]
  })
}
