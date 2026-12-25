import { useRef, type Ref } from 'react'
import { carryOut, getRaisePlan, type RaisePlan } from '../game/raisePlan'
import type { Debt, GameState } from '../game/state'
import { debtPlanTexts } from '../i18n/debtPlan'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { interpolate } from '../i18n/ui'
import MoneyTransfer from './MoneyTransfer'
import type { ChangeGame } from './propertyMoves'
import TabIcon from './TabIcon'
import { undoTexts } from '../i18n/undo'

type Props = {
  game: GameState
  language: Language
  debt: Debt
  paymentQueue: readonly Debt[]
  open: boolean
  bankruptcyDialogRef: Ref<HTMLDivElement>
  sheetRef: Ref<HTMLElement>
  canPayDebt: boolean
  confirmBankruptcy: boolean
  /** The button that asked, or null when the question is answered. */
  onConfirmBankruptcy: (opener: HTMLElement | null) => void
  onPayDebt: () => void
  onDeclareBankruptcy: () => void
  onManage: () => void
  /** Carries out the proposed mortgages and sales. */
  onChange?: ChangeGame
  onUndo?: () => void
}

/** The spaces of a plan in words; several buildings of one street are counted. */
function describePlan({ steps }: RaisePlan, nameOf: (index: number) => string, texts: { mortgage: string; sell: string }): string {
  const mortgaged = steps.filter(({ type }) => type === 'mortgageProperty').map(({ propertyIndex }) => nameOf(propertyIndex))
  const sold = new Map<number, number>()
  for (const { type, spaces } of steps) if (type !== 'mortgageProperty') for (const index of spaces) sold.set(index, (sold.get(index) ?? 0) + 1)
  return [
    ...(mortgaged.length ? [interpolate(texts.mortgage, { spaces: mortgaged.join(', ') })] : []),
    ...(sold.size ? [interpolate(texts.sell, { spaces: [...sold].map(([index, count]) => nameOf(index) + (count > 1 ? ` ×${count}` : '')).join(', ') })] : []),
  ].join(' ')
}

/** A payment that a player cannot make at once, and the ones that wait behind it. */
export default function DebtSheet({ game, language, debt, paymentQueue, open, sheetRef, bankruptcyDialogRef, canPayDebt, confirmBankruptcy, onConfirmBankruptcy, onPayDebt, onDeclareBankruptcy, onManage, onChange, onUndo }: Props) {
  const { board, money, ui, dictionary, playerName } = getGameView(game, language)
  const t = debtPlanTexts[language]
  const plan = getRaisePlan(game)
  const proposal = plan?.enough && onChange ? plan : null
  const cash = game.players.find((player) => player.id === debt.debtorId)?.cash ?? 0
  const bankruptcyTriggerRef = useRef<HTMLButtonElement>(null)
  const payRef = useRef<HTMLButtonElement>(null)
  return (
    <section ref={sheetRef} className="panel__debt mobile-game-sheet" role={open ? "dialog" : "region"} aria-modal={open ? true : undefined} aria-labelledby="debt-heading" tabIndex={-1} data-game-sheet="debt" data-sheet-open={open} data-single-payment={paymentQueue.length === 1}>
      <h2 id="debt-heading">{ui.panel.paymentRequired}</h2>
      <MoneyTransfer game={game} move={{ from: debt.debtorId, to: debt.creditorId, amount: debt.amount }} amount={money(debt.amount)} />
      <div className="panel__next-action">
        <p><strong>{ui.panel.nextPlayerAction}</strong></p>
        <p>
          <span className="token" style={{ background: game.players.find((player) => player.id === debt.debtorId)?.color }} aria-hidden="true" />{' '}
          <strong>{playerName(debt.debtorId)}</strong> {ui.panel.resolvePayment}
        </p>
      </div>
      <p className="panel__debt-context"><strong>{ui.panel.interruptedTurn}</strong> {playerName(game.players[game.current].id)} {ui.panel.resumesAfterQueue}</p>
      <p><strong>{ui.panel.debtor}</strong> {playerName(debt.debtorId)}</p>
      <p><strong>{dictionary.dialogs.creditor}:</strong> {playerName(debt.creditorId)}</p>
      <p className="panel__debt-amount"><strong>{ui.panel.outstandingAmount}</strong> {money(debt.amount)}</p>
      {plan && (
        <p className="panel__debt-plan">
          <strong>{interpolate(t.short, { amount: money(debt.amount - cash) })}</strong>{' '}
          {plan.enough ? describePlan(plan, (index) => board[index].name, t) : plan.raised > 0 ? interpolate(t.notEnough, { amount: money(plan.raised) }) : t.nothingToSell}
        </p>
      )}
      {!proposal && (
        <button type="button" className="panel__debt-manage" onClick={onManage} data-dialog-initial-focus={canPayDebt ? undefined : true}>
          {dictionary.common.properties}
        </button>
      )}
      <div className="panel__payment-queue" aria-label={ui.panel.paymentQueue}>
        <h3>{interpolate(ui.panel.remainingPaymentQueue, { count: paymentQueue.length })}</h3>
        <ol>
          {paymentQueue.map((payment, index) => (
            <li key={index} aria-current={index === 0 ? 'step' : undefined}>
              <span className="panel__queue-position">{index === 0 ? ui.panel.next : `#${index + 1}`}</span>
              <span>
                <strong>{playerName(payment.debtorId)}</strong> {ui.panel.pays} {playerName(payment.creditorId)} — {money(payment.amount)}
                {index === 0 && <span className="panel__queue-current"> {ui.panel.currentObligation}</span>}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="panel__debt-actions" aria-label={ui.panel.debtActions}>
        {proposal ? (
          <>
            <button type="button" className="panel__debt-raise panel__debt-wide" data-dialog-initial-focus onClick={() => {
              onChange?.((current) => carryOut(current, proposal))
              // The same place now holds the payment, which is the next step.
              requestAnimationFrame(() => payRef.current?.focus())
            }}>{t.raise}<small> +{money(proposal.raised)}</small></button>
            <button type="button" className="panel__debt-manage" onClick={onManage}>{t.chooseOther}</button>
          </>
        ) : (
          <button ref={payRef} type="button" className={canPayDebt ? 'panel__debt-wide' : undefined} onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : ui.panel.notEnoughCash} data-dialog-initial-focus={canPayDebt || undefined}>
            {interpolate(ui.panel.settleDebt, { amount: money(debt.amount) })}
          </button>
        )}
        {!canPayDebt && (
          <>
            {confirmBankruptcy && (
              <div ref={bankruptcyDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="bankruptcy-heading" tabIndex={-1}>
                <h3 id="bankruptcy-heading">{ui.panel.confirmBankruptcy}</h3>
                <p>
                  {debt.creditorId === null
                    ? ui.panel.bankruptcyToBank
                    : interpolate(ui.panel.bankruptcyToPlayer, { player: playerName(debt.creditorId) })}
                  {' '}{ui.panel.bankruptcyCannotUndo}
                  {plan?.enough && <> <strong>{t.stillPayable}</strong></>}
                </p>
                <button type="button" onClick={() => { onDeclareBankruptcy(); onConfirmBankruptcy(null) }}>{ui.panel.confirmBankruptcy}</button>
                <button type="button" onClick={() => onConfirmBankruptcy(null)} data-dialog-initial-focus>{dictionary.common.cancel}</button>
              </div>
            )}
            <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => onConfirmBankruptcy(bankruptcyTriggerRef.current)}>{ui.panel.declareBankruptcy}</button>
          </>
        )}
        {onUndo && <button type="button" className="panel__sheet-undo" onClick={onUndo}><TabIcon name="undo" />{undoTexts[language].undo}</button>}
      </div>
    </section>
  )
}
