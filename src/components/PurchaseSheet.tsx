import type { Ref } from 'react'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { getNextRollRisk } from '../game/reach'
import { missingMoney } from '../game/rules'
import { houseRuleTexts } from '../i18n/houseRules'
import { interpolate } from '../i18n/ui'
import { reachTexts } from '../i18n/reach'
import { raiseMoneyTexts } from '../i18n/raiseMoney'
import { debtPlanTexts } from '../i18n/debtPlan'
import { carryOut, getRaisePlan } from '../game/raisePlan'
import { describePlan } from './describePlan'
import type { ChangeGame } from './propertyMoves'
import { undoTexts } from '../i18n/undo'
import AdviceNote from './AdviceNote'
import GroupProgress from './GroupProgress'
import RentStrip from './RentStrip'
import TabIcon from './TabIcon'

type Props = {
  game: GameState
  language: Language
  sheetRef: Ref<HTMLElement>
  spaceName: string
  hints: boolean
  canBuy: boolean
  onBuy: () => void
  onPass: () => void
  /** Opens the properties, for another choice than the proposed one. */
  onRaiseMoney: () => void
  /** Carries out the proposed mortgages and sales. */
  onChange?: ChangeGame
  onUndo?: () => void
}

/** Buying the space a player stands on, or leaving it to an auction. */
export default function PurchaseSheet({ game, language, sheetRef, spaceName, hints, canBuy, onBuy, onPass, onRaiseMoney, onChange, onUndo }: Props) {
  const { board, money, priceFor, ui } = getGameView(game, language)
  // A little money is missing, and the player's own properties can bring it in.
  const missing = missingMoney(game)
  const plan = getRaisePlan(game)
  const raisable = plan?.enough ? plan : null
  const price = priceFor(game.players[game.current].position)
  const player = game.players[game.current]
  const risk = player.cash >= price ? getNextRollRisk(game, player.id, player.cash - price) : null
  const purchaseSpace = board[game.players[game.current].position]
  return (
    <section ref={sheetRef} className="contextual-decision mobile-game-sheet panel__purchase-decision" role="dialog" aria-modal="true" aria-labelledby="purchase-decision-heading" aria-describedby={`purchase-decision-description${risk ? ' purchase-risk' : ''}${hints ? ' purchase-advice' : ''} purchase-pass-hint`} tabIndex={-1} data-game-sheet="purchase">
      <h2 id="purchase-decision-heading">{ui.panel.buyProperty}</h2>
      <p id="purchase-decision-description" className={`panel__auction-property${purchaseSpace.type === 'property' ? ` space--group-${purchaseSpace.group}` : ''}`}>
        <span
          className={purchaseSpace.type === 'property' ? `panel__auction-band space--group-${purchaseSpace.group}` : 'panel__auction-band panel__auction-band--plain'}
          aria-hidden="true"
        />
        <strong className="panel__auction-property-name">{spaceName}</strong>
        <span className="panel__auction-price">{ui.panel.purchasePrice} {money(price)}</span>
      </p>
      <RentStrip game={game} index={game.players[game.current].position} language={language} />
      <GroupProgress game={game} index={game.players[game.current].position} language={language} />
      {game.players[game.current].cash >= price && <p className="panel__purchase-cash">{ui.panel.cashAfterPurchase} <strong>{money(game.players[game.current].cash - price)}</strong></p>}
      {risk && <p id="purchase-risk" className="panel__purchase-risk">{interpolate(reachTexts[language].risk, { percent: risk.percent, amount: money(risk.highest) })}</p>}
      {raisable && <p className="panel__money-short"><strong>{interpolate(debtPlanTexts[language].short, { amount: money(missing ?? 0) })}</strong> {describePlan(raisable, game, language)}</p>}
      {hints && <AdviceNote id="purchase-advice" game={game} language={language} />}
      <p id="purchase-pass-hint" className="panel__purchase-hint">{game.houseRules?.includes('noAuctions') ? houseRuleTexts[language].passHint : ui.panel.passHint}</p>
      <div className="panel__debt-actions">
        {raisable
          ? <button type="button" className="panel__raise-money" onClick={() => onChange?.((current) => carryOut(current, raisable))} data-dialog-initial-focus>{raiseMoneyTexts[language].raise}<small> +{money(raisable.raised)}</small></button>
          : <button type="button" onClick={onBuy} disabled={!canBuy} data-dialog-initial-focus>{ui.panel.buyProperty}<small> {money(price)}</small></button>}
        <button type="button" className="board-center-actions__secondary" onClick={onPass}>{game.houseRules?.includes('noAuctions') ? houseRuleTexts[language].pass : ui.panel.pass}</button>
        {raisable && <button type="button" className="panel__raise-other" onClick={onRaiseMoney}>{debtPlanTexts[language].chooseOther}</button>}
        {onUndo && <button type="button" className="panel__sheet-undo" onClick={onUndo}><TabIcon name="undo" />{undoTexts[language].undo}</button>}
      </div>
    </section>
  )
}
