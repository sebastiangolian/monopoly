import type { Ref } from 'react'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { jailAttemptsLeft, MAX_JAIL_ATTEMPTS, missingMoney } from '../game/rules'
import { interpolate } from '../i18n/ui'
import { raiseMoneyTexts } from '../i18n/raiseMoney'
import { debtPlanTexts } from '../i18n/debtPlan'
import { carryOut, getRaisePlan } from '../game/raisePlan'
import { describePlan } from './describePlan'
import type { ChangeGame } from './propertyMoves'
import { undoTexts } from '../i18n/undo'
import AdviceNote from './AdviceNote'
import { SpaceIcon } from './SpaceIcon'
import TabIcon from './TabIcon'

type Props = {
  game: GameState
  language: Language
  sheetRef: Ref<HTMLElement>
  hints: boolean
  canPayBail: boolean
  canUseJailCard: boolean
  onPayBail: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  /** Opens the properties, for another choice than the proposed one. */
  onRaiseMoney: () => void
  /** Carries out the proposed mortgages and sales. */
  onChange?: ChangeGame
  onUndo?: () => void
}

/** The three ways out of Jail. */
export default function JailSheet({ game, language, sheetRef, hints, canPayBail, canUseJailCard, onPayBail, onUseJailCard, onRollForDoubles, onRaiseMoney, onChange, onUndo }: Props) {
  const { edition, money, ui, dictionary } = getGameView(game, language)
  // A little money is missing, and the player's own properties can bring it in.
  const missing = missingMoney(game)
  const plan = getRaisePlan(game)
  const raisable = plan?.enough ? plan : null
  return (
    <section ref={sheetRef} className="contextual-decision mobile-game-sheet panel__jail-dialog" role="dialog" aria-modal="true" aria-labelledby="jail-decision-heading" aria-describedby={hints ? 'jail-advice' : undefined} tabIndex={-1} data-game-sheet="jail">
      <h2 id="jail-decision-heading">{dictionary.game.jail}</h2>
      <span className="panel__jail-figure" aria-hidden="true"><SpaceIcon name="jail" /></span>
      <div className="panel__jail-tries">
        <span className="panel__jail-dice" aria-hidden="true">
          {Array.from({ length: MAX_JAIL_ATTEMPTS }, (_, index) => (
            <svg key={index} className={index < jailAttemptsLeft(game.players[game.current]) ? undefined : 'is-used'} viewBox="0 0 34 20" focusable="false">
              <path d="M4 3h11v11H4zM19 6h11v11H19z" /><path className="panel__jail-pips" d="M6.500 5.500h2v2h-2zM10.500 9.500h2v2h-2zM21.500 8.500h2v2h-2zM25.500 12.500h2v2h-2z" />
            </svg>
          ))}
        </span>
        <strong>{interpolate(ui.panel.jailTries, { remaining: jailAttemptsLeft(game.players[game.current]), total: MAX_JAIL_ATTEMPTS })}</strong>
        <p>{interpolate(ui.panel.jailRule, { bail: money(edition.economy.jailBail) })}</p>
      </div>
      {raisable && <p className="panel__money-short"><strong>{interpolate(debtPlanTexts[language].short, { amount: money(missing ?? 0) })}</strong> {describePlan(raisable, game, language)}</p>}
      {hints && <AdviceNote id="jail-advice" game={game} language={language} />}
      <div className="panel__debt-actions">
        {raisable
          ? <button type="button" className="panel__raise-money" onClick={() => onChange?.((current) => carryOut(current, raisable))} data-dialog-initial-focus>{raiseMoneyTexts[language].raise}<small> +{money(raisable.raised)}</small></button>
          : <button type="button" onClick={onPayBail} disabled={!canPayBail} data-dialog-initial-focus>{ui.panel.payBail} {money(edition.economy.jailBail)}</button>}
        {canUseJailCard && <button type="button" onClick={onUseJailCard}>{ui.panel.useJailCard}</button>}
        <button type="button" onClick={onRollForDoubles}>{ui.panel.rollDoubles}</button>
        {raisable && <button type="button" className="panel__raise-other" onClick={onRaiseMoney}>{debtPlanTexts[language].chooseOther}</button>}
        {onUndo && <button type="button" className="panel__sheet-undo" onClick={onUndo}><TabIcon name="undo" />{undoTexts[language].undo}</button>}
      </div>
    </section>
  )
}
