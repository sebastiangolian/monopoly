import type { ReactNode } from 'react'
import type { BankruptcySummary, GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { interpolate } from '../i18n/ui'
import { peopleOutTexts } from '../i18n/peopleOut'

type Props = {
  game: GameState
  language: Language
  summary: BankruptcySummary
  close: ReactNode
  /** Plays the rest of the game at once, when only computers are left. */
  onShowResult?: () => void
}

/** What a bankrupt player leaves behind, and to whom. */
export default function BankruptcyNotice({ game, language, summary, close, onShowResult }: Props) {
  const { edition, board, money, mortgageInterestFor, ui, dictionary } = getGameView(game, language)
  const transferredMortgages = summary.creditorName
    ? summary.properties.map((name) => edition.spaces.findIndex((candidate) => candidate.space.name === name))
        .filter((index) => index >= 0 && game.mortgaged.includes(index) && game.owners[index] !== undefined)
    : []
  const transferInterest = transferredMortgages.reduce((total, index) => {
    const candidate = board[index]
    return candidate.type === 'property' || candidate.type === 'railroad' || candidate.type === 'utility'
      ? total + mortgageInterestFor(index)
      : total
  }, 0)
  return (
    <section className="panel__debt panel__bankruptcy panel__notice" aria-labelledby="bankruptcy-summary-heading">
      <h2 id="bankruptcy-summary-heading">{interpolate(dictionary.dialogs.bankruptcyTitle, { player: summary.debtorName })}</h2>
      <p><strong>{dictionary.dialogs.creditor}:</strong> {summary.creditorName ?? dictionary.common.bank}</p>
      {summary.creditorName ? (
        <>
          <p><strong>{dictionary.dialogs.cashTransferred}:</strong> {money(summary.cash)}</p>
          <p><strong>{dictionary.dialogs.buildingProceeds}:</strong> {money(summary.buildingProceeds)}</p>
          <p><strong>{dictionary.dialogs.propertiesTransferred} ({summary.properties.length}):</strong> {summary.properties.length ? summary.properties.join(', ')  : dictionary.common.none}</p>
          {transferredMortgages.length > 0 && (
            <p role="note">{interpolate(dictionary.dialogs.mortgageInterest, { amount: money(transferInterest) })}</p>
          )}
          <p><strong>{dictionary.dialogs.cardsTransferred} ({summary.jailFreeCards.length}):</strong> {summary.jailFreeCards.length ? summary.jailFreeCards.map((deck) => deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest).join(', ')  : dictionary.common.none}</p>
        </>
      ) : (
        <>
          {summary.buildingProceeds > 0 && <p><strong>{ui.panel.buildingsLiquidated}</strong> {money(summary.buildingProceeds)} {ui.panel.returnedToBank}</p>}
          <p>{ui.panel.assetsReturned}</p>
        </>
      )}
      {onShowResult && (
        <>
          <p><strong>{peopleOutTexts[language].note}</strong></p>
          <button type="button" className="panel__notice-result" onClick={onShowResult}>{peopleOutTexts[language].result}</button>
        </>
      )}
      {close}
    </section>
  )
}
