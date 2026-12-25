import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { HOUSE_COST_BY_GROUP } from '../game/rents'
import type { GameState } from '../game/state'
import { getDictionary } from '../i18n/index'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'

/** What the sheets and tabs of a game need to show it: its board, its prices and the texts of the language. */
export function getGameView(game: GameState, language: Language) {
  const edition = getEdition(game.editionId)
  const board = edition.spaces.map(({ space }) => space)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const roundMortgage = (amount: number) => edition.mortgage.rounding === 'floor'
    ? Math.floor(amount)
    : edition.mortgage.rounding === 'ceil' ? Math.ceil(amount) : Math.round(amount)
  const priceFor = (index: number) => {
    const id = edition.spaces[index]?.id
    const base = board[index]
    return edition.pricing.mode === 'custom' && id && edition.pricing.prices?.[id] !== undefined
      ? edition.pricing.prices[id]
      : base && 'price' in base ? base.price : 0
  }
  const mortgageValueFor = (index: number) => {
    const id = edition.spaces[index]?.id
    const override = edition.pricing.mode === 'custom' && id ? edition.pricing.mortgageValues?.[id] : undefined
    return override ?? roundMortgage(priceFor(index) * edition.mortgage.valueRatio)
  }
  const mortgageInterestFor = (index: number) => roundMortgage(mortgageValueFor(index) * edition.mortgage.interestRate)
  const unmortgageCostFor = (index: number) => mortgageValueFor(index) + mortgageInterestFor(index)
  const houseCostFor = (group: keyof typeof HOUSE_COST_BY_GROUP) => edition.pricing.mode === 'custom'
    ? edition.pricing.houseCosts[group]
    : HOUSE_COST_BY_GROUP[group]
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const playerName = (id: number | null) => id === null
    ? dictionary.common.bank
    : game.players.find((player) => player.id === id)?.name ?? ui.panel.unknownPlayer
  return { edition, board, money, priceFor, mortgageValueFor, mortgageInterestFor, unmortgageCostFor, houseCostFor, ui, dictionary, playerName }
}
