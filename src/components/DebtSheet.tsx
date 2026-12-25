import { useRef, type Ref } from 'react'
import type { Debt, GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { interpolate } from '../i18n/ui'
import MoneyTransfer from './MoneyTransfer'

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
}

/** A payment that a player cannot make at once, and the ones that wait behind it. */
export default function DebtSheet({ game, language, debt, paymentQueue, open, sheetRef, bankruptcyDialogRef, canPayDebt, confirmBankruptcy, onConfirmBankruptcy, onPayDebt, onDeclareBankruptcy, onManage }: Props) {
  const { money, ui, dictionary, playerName } = getGameView(game, language)
  const bankruptcyTriggerRef = useRef<HTMLButtonElement>(null)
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
      <button type="button" className="panel__debt-manage" onClick={onManage} data-dialog-initial-focus>
        {dictionary.common.properties}
      </button>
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
        <button type="button" onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : ui.panel.notEnoughCash}>
          {interpolate(ui.panel.settleDebt, { amount: money(debt.amount) })}
        </button>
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
                </p>
                <button type="button" onClick={() => { onDeclareBankruptcy(); onConfirmBankruptcy(null) }}>{ui.panel.confirmBankruptcy}</button>
                <button type="button" onClick={() => onConfirmBankruptcy(null)} data-dialog-initial-focus>{dictionary.common.cancel}</button>
              </div>
            )}
            <button ref={bankruptcyTriggerRef} type="button" hidden={confirmBankruptcy} onClick={() => onConfirmBankruptcy(bankruptcyTriggerRef.current)}>{ui.panel.declareBankruptcy}</button>
          </>
        )}
      </div>
    </section>
  )
}
