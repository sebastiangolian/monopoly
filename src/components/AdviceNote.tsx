import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { getAdvice, type Advice } from '../game/advice'
import type { ComputerTradeProposal } from '../game/ai/trade-proposal'
import type { GameState } from '../game/state'
import { adviceTexts } from '../i18n/advice'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'

const STORAGE_KEY = 'monopoly-hints'

export function readHints(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function persistHints(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // The preference still works for this session when storage is unavailable.
  }
}

export function describeAdvice(advice: Advice, game: GameState, language: Language): string {
  const t = adviceTexts[language]
  const edition = getEdition(game.editionId)
  switch (advice.type) {
    case 'buy': return advice.reason === 'blocks'
      ? interpolate(t.blocks, { player: game.players.find(({ id }) => id === advice.playerId)?.name ?? '' })
      : t[advice.reason]
    case 'raise': return advice.auction ? t.raise : t.raiseToBuy
    case 'pass': return advice.reason === 'auction' ? t.passToBid : t.pass
    case 'bid': return interpolate(t.bid, { amount: formatCurrency(advice.limit, edition, language) })
    case 'dropOut': return advice.reason === 'cash' ? t.dropCash : t.dropValue
    case 'jail': return advice.action === 'rollForDoubles' ? { safe: t.staySafe, cash: t.stayCash, last: t.stayLast }[advice.reason] : advice.reason === 'rents' ? t.leaveForRents : advice.reason === 'lap' ? interpolate(t.leaveForLap, { start: edition.spaces[0].space.name }) : t[advice.action]
    case 'trade': return interpolate(t.trade, {
      spaces: advice.proposal.request.properties.map((index) => edition.spaces[index].space.name).join(', '),
      player: game.players.find(({ id }) => id === advice.proposal.recipientId)?.name ?? '',
    })
    case 'answer': return advice.reason === 'monopolyRisk'
      ? interpolate(t.monopolyRisk, { player: game.players.find(({ id }) => id === game.trade?.proposerId)?.name ?? '' })
      : t[advice.reason]
    case 'build': return interpolate(t[advice.building], { space: edition.spaces[advice.propertyIndex].space.name })
  }
}

/** One line for beginners: what a hard computer would do now, and why. */
export default function AdviceNote({ game, language, id, onTrade }: { game: GameState; language: Language; id?: string; onTrade?: (proposal: ComputerTradeProposal) => void }) {
  const advice = getAdvice(game)
  if (advice?.type === 'trade' && onTrade) {
    return <button type="button" id={id} className="advice advice--action" onClick={() => onTrade(advice.proposal)}><span aria-hidden="true">💡</span> <span>{describeAdvice(advice, game, language)}</span></button>
  }
  return advice && <p id={id} className="advice"><span aria-hidden="true">💡</span> <span>{describeAdvice(advice, game, language)}</span></p>
}
