import { getEdition } from '../editions'
import { chooseAuctionBid } from './ai/auction-strategy'
import { chooseHotelToBuild, chooseHouseToBuild } from './ai/building-strategy'
import { getCashReserve } from './ai/cash-reserve'
import { chooseComputerAction, completesGroup, losesRentInJail } from './ai/index'
import { chooseComputerTradeProposal, type ComputerTradeProposal } from './ai/trade-proposal'
import { tradeRefusal } from './ai/trade-strategy'
import { askMore, HAGGLE_STEPS } from './haggle'
import { canBid, chooseMortgagesForPurchase } from './ai/debt-strategy'
import { canBuy, canPayBail, canRaiseMissing, jailAttemptsLeft } from './rules'
import type { GameState } from './state'

export type Advice =
  | { type: 'buy'; reason: 'completes' | 'collects' | 'rent' }
  /** Another player is one space short of the set. */
  | { type: 'buy'; reason: 'blocks'; playerId: number }
  /** Mortgages bring in the price of the last space of a set, to bid with or, without auctions, to buy it. */
  | { type: 'raise'; auction: boolean }
  | { type: 'pass'; reason?: 'auction' }
  | { type: 'bid'; limit: number }
  | { type: 'dropOut'; reason: 'value' | 'cash' }
  /** `rents`: by a house rule the player would collect none in Jail; `lap`: they cannot buy before passing GO. */
  | { type: 'jail'; action: 'payBail' | 'useJailCard'; reason?: 'rents' | 'lap' }
  | { type: 'jail'; action: 'rollForDoubles'; reason: 'safe' | 'cash' | 'last' }
  | { type: 'build'; propertyIndex: number; building: 'house' | 'hotel' }
  /** A trade that both sides gain by. */
  | { type: 'trade'; proposal: ComputerTradeProposal }
  /** An answer to an offer; a computer that made it can be asked for more first, which loses nothing. */
  | { type: 'answer'; reason: 'worth' | 'askMore' | 'monopolyRisk' | 'unfavourable' }

function whyBuy(game: GameState, playerId: number, index: number): Advice {
  const spaces = getEdition(game.editionId).spaces.map(({ space }) => space)
  const keyOf = (position: number) => {
    const space = spaces[position]
    return space.type === 'property' ? space.group : space.type
  }
  const others = spaces.flatMap((_, position) => position !== index && keyOf(position) === keyOf(index) ? [game.owners[position]] : [])
  if (others.every((owner) => owner === playerId)) return { type: 'buy', reason: 'completes' }
  const rival = others[0]
  if (rival !== undefined && rival !== playerId && others.every((owner) => owner === rival)) return { type: 'buy', reason: 'blocks', playerId: rival }
  return { type: 'buy', reason: others.includes(playerId) ? 'collects' : 'rent' }
}

/** True when the trade brings the last streets of a colour. */
function ownsGroupAfter(game: GameState, playerId: number, { propertyIndex, request }: ComputerTradeProposal): boolean {
  const { spaces } = getEdition(game.editionId)
  const groupOf = (index: number) => { const { space } = spaces[index]; return space.type === 'property' ? space.group : null }
  return spaces.every((_, index) => groupOf(index) !== groupOf(propertyIndex) || game.owners[index] === playerId || request.properties.includes(index))
}

/** True when the last thing that happened is a mortgage or a sold building. */
function hasRaisedMoney(game: GameState): boolean {
  const last = game.events?.at(-1)
  return (last?.type === 'propertyFinancing' && last.action === 'mortgaged') || (last?.type === 'buildingChanged' && last.action === 'soldBuilding')
}

/** What a hard computer would do in the place of the person who decides now, and why; null when there is nothing to choose. */
export function getAdvice(game: GameState): Advice | null {
  const actorId = game.phase === 'auction' ? game.auction?.currentBidderId : game.phase === 'trade' ? game.trade?.recipientId : game.players[game.current]?.id
  const actor = game.players.find(({ id }) => id === actorId)
  if (!actor || actor.bankrupt || actor.controller !== 'human') return null
  const asComputer: GameState = {
    ...game,
    players: game.players.map((player) => player === actor ? { ...player, controller: 'computer', difficulty: 'hard' } : player),
  }
  const choose = () => chooseComputerAction(asComputer, actor.id, () => 0.5).type
  switch (game.phase) {
    case 'decision':
      if (!canBuy(game)) return chooseMortgagesForPurchase(asComputer, actor.id).length > 0 ? { type: 'raise', auction: !game.houseRules?.includes('noAuctions') } : canRaiseMissing(game) ? { type: 'pass' } : null
      if (choose() === 'buy') return whyBuy(game, actor.id, actor.position)
      // The player has just raised the money for the last space of a set, as the hint said.
      if (hasRaisedMoney(game) && completesGroup(asComputer, actor.id)) {
        // With too little for a bid on top of the reserve, buying is the only way to the set.
        return game.houseRules?.includes('noAuctions') || !canBid(asComputer, actor.id) ? whyBuy(game, actor.id, actor.position) : { type: 'pass', reason: 'auction' }
      }
      return { type: 'pass' }
    case 'auction': {
      const { bid, maximumBid, reason } = chooseAuctionBid(asComputer, actor.id)
      if (bid !== null) return { type: 'bid', limit: maximumBid }
      return { type: 'dropOut', reason: reason === 'insufficient-cash' ? 'cash' : 'value' }
    }
    case 'jail': {
      const action = choose()
      if (action === 'payBail' || action === 'useJailCard') return { type: 'jail', action, ...(losesRentInJail(game, actor.id) ? { reason: 'rents' as const } : game.houseRules?.includes('firstLap') && !actor.lapped ? { reason: 'lap' as const } : {}) }
      const affordable = canPayBail(game) && actor.cash - getEdition(game.editionId).economy.jailBail >= getCashReserve(asComputer, actor.id)
      // The third try ends the stay in any case; a held card would cost nothing.
      const reason = jailAttemptsLeft(actor) <= 1 ? 'last' : affordable || actor.jailFreeCards.length > 0 ? 'safe' : 'cash'
      return { type: 'jail', action: 'rollForDoubles', reason }
    }
    case 'trade': {
      const { proposerId, offer, request } = game.trade!
      const refusal = tradeRefusal(asComputer, proposerId, actor.id, offer, request)
      return { type: 'answer', reason: refusal ?? (askMore(game, HAGGLE_STEPS[0]) === game ? 'worth' : 'askMore') }
    }
    case 'endTurn': {
      // Another person would get the advice of the same hard computer, so nothing is proposed that it would reject.
      const proposal = chooseComputerTradeProposal({
        ...game, players: game.players.map((player) => player.controller === 'human' ? { ...player, controller: 'computer', difficulty: 'hard' } : player),
      }, actor.id)
      const trade: Advice | null = proposal && { type: 'trade', proposal }
      // A whole colour before anything else; otherwise what the player can build at once.
      if (proposal && ownsGroupAfter(game, actor.id, proposal)) return trade
      const hotel = chooseHotelToBuild(asComputer, actor.id)
      const best = hotel ?? chooseHouseToBuild(asComputer, actor.id)
      return best ? { type: 'build', propertyIndex: best.propertyIndex, building: hotel ? 'hotel' : 'house' } : trade
    }
    default: return null
  }
}
