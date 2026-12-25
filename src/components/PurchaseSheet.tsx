import type { Ref } from 'react'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { houseRuleTexts } from '../i18n/houseRules'
import AdviceNote from './AdviceNote'
import GroupProgress from './GroupProgress'
import RentStrip from './RentStrip'

type Props = {
  game: GameState
  language: Language
  sheetRef: Ref<HTMLElement>
  spaceName: string
  hints: boolean
  canBuy: boolean
  onBuy: () => void
  onPass: () => void
}

/** Buying the space a player stands on, or leaving it to an auction. */
export default function PurchaseSheet({ game, language, sheetRef, spaceName, hints, canBuy, onBuy, onPass }: Props) {
  const { board, money, priceFor, ui } = getGameView(game, language)
  const price = priceFor(game.players[game.current].position)
  const purchaseSpace = board[game.players[game.current].position]
  return (
    <section ref={sheetRef} className="contextual-decision mobile-game-sheet panel__purchase-decision" role="dialog" aria-modal="true" aria-labelledby="purchase-decision-heading" aria-describedby={`purchase-decision-description${hints ? ' purchase-advice' : ''} purchase-pass-hint`} tabIndex={-1} data-game-sheet="purchase">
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
      {hints && <AdviceNote id="purchase-advice" game={game} language={language} />}
      <p id="purchase-pass-hint" className="panel__purchase-hint">{game.houseRules?.includes('noAuctions') ? houseRuleTexts[language].passHint : ui.panel.passHint}</p>
      <div className="panel__debt-actions">
        <button type="button" onClick={onBuy} disabled={!canBuy} data-dialog-initial-focus>{ui.panel.buyProperty}<small> {money(price)}</small></button>
        <button type="button" className="board-center-actions__secondary" onClick={onPass}>{game.houseRules?.includes('noAuctions') ? houseRuleTexts[language].pass : ui.panel.pass}</button>
      </div>
    </section>
  )
}
