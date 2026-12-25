import type { Ref } from 'react'
import type { GameState, TradeAssets, TradeState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { askMore, canHaggle, HAGGLE_STEPS } from '../game/haggle'
import { getCounterTable } from '../game/rules'
import { counterOfferTexts } from '../i18n/counterOffer'
import { haggleTexts } from '../i18n/haggle'
import { interpolate } from '../i18n/ui'
import AdviceNote from './AdviceNote'
import TokenFigure from './TokenFigure'
import TradeOutcome from './TradeOutcome'

const scrollToAnswer = (answer: HTMLElement | null) => answer?.scrollIntoView({ block: 'nearest' })

type Props = {
  game: GameState
  language: Language
  /** Beginners see whether a hard computer would accept. */
  hints?: boolean
  trade: TradeState
  sheetRef: Ref<HTMLElement>
  acceptRef: Ref<HTMLButtonElement>
  revealed: boolean
  sharedDevice: boolean
  onReveal: () => void
  onHaggle?: (more: number) => void
  onAcceptTrade?: () => void
  onRejectTrade?: () => void
  /** Opens the form with this offer turned around. */
  onCounter?: () => void
}

/** An offer on the table: what each side gives, and the answer. */
export default function TradeSheet({ game, language, hints = false, trade, sheetRef, acceptRef, revealed, sharedDevice, onReveal, onHaggle, onAcceptTrade, onRejectTrade, onCounter }: Props) {
  const { board, money, ui, dictionary } = getGameView(game, language)
  const proposer = game.players.find((candidate) => candidate.id === trade.proposerId)
  const recipient = game.players.find((candidate) => candidate.id === trade.recipientId)
  const recipientIndex = game.players.findIndex((candidate) => candidate.id === trade.recipientId)
  // The cash and the deeds that change hands, as they look elsewhere in the game.
  const describeAssets = (assets: TradeAssets) => (
    <ul className="trade-assets">
      {assets.cash > 0 && <li className="trade-assets__cash"><span className="sr-only">{ui.panel.tradeCash} </span>{money(assets.cash)}</li>}
      {assets.properties.map((index) => {
        const property = board[index]
        return <li key={index} className={`trade-assets__deed${property?.type === 'property' ? ` space--group-${property.group}` : ''}`}>{property?.name ?? dictionary.common.unknownProperty}{game.mortgaged.includes(index) && <small> ({ui.panel.mortgaged})</small>}</li>
      })}
      {assets.jailFreeCards.map((deck) => <li key={deck} className={`trade-assets__deed trade-assets__deed--${deck}`}>{interpolate(ui.panel.jailCard, { deck: deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest })}</li>)}
      {assets.cash === 0 && assets.properties.length === 0 && assets.jailFreeCards.length === 0 && <li>{dictionary.common.none}</li>}
    </ul>
  )
  const computerTradeRecipient = recipient?.controller === 'computer'
  return (
    <section ref={sheetRef} className="panel__trade panel__trade-handover mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="trade-handover-heading" aria-describedby={computerTradeRecipient ? undefined : 'trade-handover-instructions'} tabIndex={-1} data-game-sheet="trade-confirmation" data-revealed={revealed}>
      <h2 id="trade-handover-heading">{computerTradeRecipient || !sharedDevice || revealed ? ui.panel.tradeOffer : ui.panel.tradeOfferPass}</h2>
      {!revealed ? (
        <div className="panel__trade-handover-gate" data-trade-private="true">
          {recipient && (
            <span className="panel__trade-handover-piece" style={{ background: recipient.color }} data-player-number={recipientIndex + 1} aria-hidden="true"><TokenFigure index={recipientIndex} /></span>
          )}
          <p id="trade-handover-instructions" className="panel__trade-hint">{ui.panel.giveDeviceTo} <strong>{recipient?.name ?? ui.panel.recipient}</strong>.</p>
          <p>{ui.panel.reviewTrade}</p>
          <button type="button" className="panel__trade-reveal" onClick={() => onReveal()} data-dialog-initial-focus>
            {recipient?.name ?? ui.panel.recipient} — {dictionary.common.continue}
          </button>
        </div>
      ) : (
        <>
      {/* Nobody has to review what a computer answers. */}
      {!computerTradeRecipient && <p id="trade-handover-instructions" className="panel__trade-hint">{ui.panel.reviewTrade}</p>}
      <div className="panel__trade-sides">
        <section><h3>{proposer?.name ?? ui.panel.proposer} {ui.panel.gives}</h3>{describeAssets(trade.offer)}</section>
        <section><h3>{recipient?.name ?? ui.panel.recipientLabel} {ui.panel.gives}</h3>{describeAssets(trade.request)}</section>
      </div>
      <TradeOutcome game={game} language={language} proposerId={trade.proposerId} recipientId={trade.recipientId} offer={trade.offer} request={trade.request} />
      {computerTradeRecipient ? (
        <p className="panel__trade-hint" role="status">
          {language === 'pl' ? 'Komputer analizuje ofertę…' : language === 'es' ? 'El ordenador está evaluando la oferta…' : 'The computer is evaluating the offer…'}
        </p>
      ) : (
        <>
        {hints && <AdviceNote game={game} language={language} />}
        {onHaggle && canHaggle(game) && (
          <div className="haggle" role="group" aria-labelledby="haggle-label">
            <p id="haggle-label">{haggleTexts[language].ask}</p>
            {HAGGLE_STEPS.map((more) => (
              <button key={more} type="button" disabled={askMore(game, more) === game} onClick={() => onHaggle(more)}>+{money(more)}</button>
            ))}
          </div>
        )}
        {trade.answer && <p className="haggle__answer" role="status" ref={scrollToAnswer}>{interpolate(haggleTexts[language].lastWord, { player: proposer?.name ?? '' })}</p>}
        {/* Above the two answers, which stay in view while the rest scrolls. */}
        {onCounter && getCounterTable(game) && <button type="button" className="panel__trade-counter" onClick={onCounter}>{counterOfferTexts[language].open}</button>}
        <div className="panel__trade-actions">
          <button ref={acceptRef} type="button" onClick={() => onAcceptTrade?.()}>{dictionary.dialogs.acceptTrade}</button>
          <button type="button" className="panel__trade-reject" onClick={() => onRejectTrade?.()} data-dialog-initial-focus>{dictionary.dialogs.rejectTrade}</button>
        </div>
        </>
      )}
        </>
      )}
    </section>
  )
}
