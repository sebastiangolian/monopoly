import { useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { getOwnTerms, ownedBy, validateTrade } from '../game/rules'
import { cashToAgree, tradeRefusal } from '../game/ai/trade-strategy'
import type { DeckName, GameState, TradeAssets } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { counterOfferTexts } from '../i18n/counterOffer'
import { getUi, interpolate } from '../i18n/ui'
import BuildingIcon from './BuildingIcon'
import { hyphenateSpaceName } from './phoneSpaceLabel'
import { isGroupBuiltUp } from './propertyMoves'
import TokenFigure from './TokenFigure'
import TradeOutcome from './TradeOutcome'

type Props = {
  game: GameState
  language: Language
  /** The player making the offer: the debtor during a debt, otherwise the current player. */
  proposerId: number
  /** A property of another player that the form asks for from the start. */
  wantedProperty?: number | null
  /** The offer this one answers, seen by the player who answers; its proposer is the only partner. `game` is the real one, with that offer. */
  counter?: { game: GameState; partnerId: number; offer: TradeAssets; request: TradeAssets }
  /** An offer to start from. */
  proposal?: { recipientId: number; offer: TradeAssets; request: TradeAssets }
  sectionRef?: Ref<HTMLElement>
  onSubmit: (recipientId: number, offer: TradeAssets, request: TradeAssets) => void
  onClose: () => void
}

/** What one tap adds to or takes off the cash of an offer. */
const CASH_STEP = 50

const TYPE_ORDER = { property: 0, railroad: 1, utility: 2 } as const

/** Stage 50: the trade offer form, opened on demand as a dialog (desktop) or full-height sheet (phone). */
export default function TradeProposalForm({ game, language, proposerId, wantedProperty = null, counter, proposal, sectionRef, onSubmit, onClose }: Props) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const edition = getEdition(game.editionId)
  const board = edition.spaces.map(({ space }) => space)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const partners = game.players.filter((candidate) => !candidate.bankrupt && candidate.id !== proposerId && (!counter || candidate.id === counter.partnerId))
  const longestWord = Math.max(...partners.flatMap((partner) => partner.name.split(/\s+/)).map((word) => word.length))
  const start = counter ?? proposal
  // With a single possible partner there is nothing to choose.
  const [recipient, setRecipient] = useState(wantedProperty !== null ? String(game.owners[wantedProperty]) : partners.length === 1 ? String(partners[0].id) : '')
  const [offerCash, setOfferCash] = useState(String(start?.offer.cash ?? 0))
  const [requestCash, setRequestCash] = useState(String(start?.request.cash ?? 0))
  const [offerProperties, setOfferProperties] = useState<number[]>([...start?.offer.properties ?? []])
  const [requestProperties, setRequestProperties] = useState<number[]>(start ? [...start.request.properties] : wantedProperty === null ? [] : [wantedProperty])
  const [offerCards, setOfferCards] = useState<DeckName[]>([...start?.offer.jailFreeCards ?? []])
  const [requestCards, setRequestCards] = useState<DeckName[]>([...start?.request.jailFreeCards ?? []])
  const sendRef = useRef<HTMLButtonElement>(null)
  const proposer = game.players.find((player) => player.id === proposerId)
  const recipientPlayer = recipient === '' ? undefined : game.players.find((player) => player.id === Number(recipient))

  // Colour-group order: streets by board position (groups are contiguous), then railroads, then utilities.
  const sortedProperties = (ownerId: number) => ownedBy(game.owners, ownerId).sort((a, b) => {
    const typeA = board[a]?.type, typeB = board[b]?.type
    const orderA = typeA && typeA in TYPE_ORDER ? TYPE_ORDER[typeA as keyof typeof TYPE_ORDER] : 3
    const orderB = typeB && typeB in TYPE_ORDER ? TYPE_ORDER[typeB as keyof typeof TYPE_ORDER] : 3
    return orderA - orderB || a - b
  })

  const isBuiltUp = (index: number) => isGroupBuiltUp(game, index)

  const propertyChips = (indexes: number[], selected: number[], setSelected: (update: (current: number[]) => number[]) => void) => (
    <ul className="trade-form__chips">
      {indexes.map((index) => {
        const space = board[index]
        return (
          <li key={index}>
            <label className="panel__trade-check trade-form__chip">
              <input type="checkbox" checked={selected.includes(index)} disabled={isBuiltUp(index)}
                onChange={(event) => setSelected((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />
              <span className={space?.type === 'property' ? `trade-form__swatch space--group-${space.group}` : 'trade-form__swatch trade-form__swatch--plain'} aria-hidden="true" />
              {space && hyphenateSpaceName(space.name)}{game.mortgaged.includes(index) ? ui.panel.mortgagedSuffix : ''}
              {isBuiltUp(index) && <span className="trade-form__built" role="img" aria-label={ui.panel.groupHasBuildings} title={ui.panel.groupHasBuildings}><BuildingIcon kind="house" /></span>}
            </label>
          </li>
        )
      })}
    </ul>
  )

  const cardChips = (cards: readonly DeckName[], selected: DeckName[], setSelected: (update: (current: DeckName[]) => DeckName[]) => void) => (
    <ul className="trade-form__chips">
      {cards.map((deck, index) => (
        <li key={index}>
          <label className="panel__trade-check trade-form__chip">
            <input type="checkbox" checked={selected.filter((card) => card === deck).length > cards.slice(0, index + 1).filter((card) => card === deck).length - 1}
              onChange={(event) => setSelected((current) => event.target.checked ? [...current, deck] : current.filter((_, cardIndex) => cardIndex !== current.findIndex((candidate) => candidate === deck)))} />
            {deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest}
          </label>
        </li>
      ))}
    </ul>
  )

  // Common amounts without the on-screen keyboard; the field between the buttons still takes any amount.
  const cashStepper = (side: string, value: string, setValue: (value: string) => void, maximum: number, input: ReactNode) => {
    const amount = Number(value) || 0
    const step = (change: number) => (
      <button type="button" className="trade-form__step" aria-label={`${side}: ${change > 0 ? '+' : '−'}${money(CASH_STEP)}`}
        // Stays focusable at the limit, so that the keyboard does not lose its place.
        aria-disabled={change > 0 ? amount >= maximum : amount <= 0}
        onClick={() => setValue(String(Math.min(maximum, Math.max(0, amount + change))))}>
        {change > 0 ? '+' : '−'}
      </button>
    )
    return <div className="trade-form__cash">{step(-CASH_STEP)}{input}{step(CASH_STEP)}</div>
  }

  const offerList = sortedProperties(proposerId)
  const requestList = recipientPlayer ? sortedProperties(recipientPlayer.id) : []
  const nothingSelected = !Number(offerCash) && !Number(requestCash) &&
    !offerProperties.length && !requestProperties.length && !offerCards.length && !requestCards.length

  // What a computer says to the offer as it stands, so that nobody has to send it again and again to find out.
  const answer = (() => {
    if (recipientPlayer?.controller !== 'computer' || nothingSelected) return null
    const offer = { cash: Number(offerCash), properties: offerProperties, jailFreeCards: offerCards }
    const request = { cash: Number(requestCash), properties: requestProperties, jailFreeCards: requestCards }
    if (!validateTrade(game, proposerId, recipientPlayer.id, offer, request)) return null
    const say = (text: string) => interpolate(text, { player: recipientPlayer.name })
    const judged = counter?.game ?? game
    const ownTerms = counter ? getOwnTerms(judged, offer, request) : null
    const refusal = ownTerms !== null && request.cash - offer.cash <= ownTerms ? null : tradeRefusal(judged, proposerId, recipientPlayer.id, offer, request)
    if (!refusal) return { text: say(ui.panel.computerLikesTrade) }
    const price = cashToAgree(game, proposerId, recipientPlayer.id, offer, request, { judged, ownTerms })
    // Asked for cash and nothing else, it simply wants something for it.
    if (!price) return { text: say(request.properties.length + request.jailFreeCards.length > 0 ? ui.panel.computerNeverAgrees : ui.panel.computerWantsMore) }
    return {
      text: say(refusal === 'monopolyRisk' ? ui.panel.computerFearsMonopoly : ui.panel.computerWantsMore),
      price,
      action: interpolate(price.offer > 0 ? ui.panel.giveMore : ui.panel.askLess, { amount: money(price.offer - price.request - offer.cash + request.cash) }),
    }
  })()

  return (
    <section ref={sectionRef} className="panel__trade mobile-game-sheet trade-form" role="dialog" aria-modal="true" aria-labelledby="trade-create-heading" tabIndex={-1} data-game-sheet="trade-create" data-sheet-open="true">
      <div className="trade-form__header">
        <h2 id="trade-create-heading">{counter ? counterOfferTexts[language].title : dictionary.dialogs.proposeTrade}</h2>
        <button type="button" className="mobile-game-sheet__close" onClick={onClose}>{dictionary.common.close}</button>
      </div>
      <p className="trade-form__description">{counter ? interpolate(counterOfferTexts[language].description, { player: partners[0]?.name ?? '' }) : ui.panel.tradeDescription}</p>
      <form onSubmit={(event) => {
        event.preventDefault()
        const cashOffer = Number(offerCash)
        const cashRequest = Number(requestCash)
        if (!proposer || !Number.isSafeInteger(cashOffer) || !Number.isSafeInteger(cashRequest) || cashOffer < 0 || cashRequest < 0) return
        const offer = { cash: cashOffer, properties: offerProperties, jailFreeCards: offerCards }
        const request = { cash: cashRequest, properties: requestProperties, jailFreeCards: requestCards }
        // An offer against the rules would be dropped without a word; the form keeps it instead.
        if (!validateTrade(game, proposerId, Number(recipient), offer, request)) return
        onSubmit(Number(recipient), offer, request)
      }}>
        {/* CSS sizes the names so that the longest word fits its card. */}
        <div role="radiogroup" aria-labelledby="trade-recipient-label" className="trade-form__partners" style={{ '--longest': longestWord } as CSSProperties}>
          <span id="trade-recipient-label" className="trade-form__partners-label">{ui.panel.tradeWith}</span>
          {partners.map((partner) => (
            <label key={partner.id} className="trade-form__chip trade-form__partner">
              <input type="radio" name="trade-recipient" required value={partner.id} checked={recipient === String(partner.id)}
                onChange={() => {
                  setRecipient(String(partner.id))
                  setRequestProperties([])
                  setRequestCards([])
                  setRequestCash((cash) => String(Math.min(Number(cash) || 0, partner.cash)))
                }} />
              <span className="trade-form__partner-token" style={{ background: partner.color }} data-player-number={game.players.indexOf(partner) + 1} aria-hidden="true"><TokenFigure index={game.players.indexOf(partner)} /></span>
              <span className="trade-form__partner-name">{partner.name}</span> <small>{money(partner.cash)}</small>
            </label>
          ))}
        </div>
        <div className="panel__trade-sides trade-form__sides">
          <fieldset><legend>{ui.panel.youGive}</legend>
            <label htmlFor="trade-offer-cash">{interpolate(ui.panel.cashAvailable, { amount: money(proposer?.cash ?? 0) })}</label>
            {cashStepper(ui.panel.youGive, offerCash, setOfferCash, proposer?.cash ?? 0,
              <input id="trade-offer-cash" type="number" min="0" max={proposer?.cash} step="1" inputMode="numeric" required value={offerCash} onFocus={(event) => event.target.select()} onChange={(event) => setOfferCash(event.target.value)} />)}
            <h3 className="trade-form__group-title">{ui.panel.properties}</h3>
            {offerList.length
              ? propertyChips(offerList, offerProperties, setOfferProperties)
              : <p className="trade-form__empty">{ui.panel.noPropertiesToOffer}</p>}
            {(proposer?.jailFreeCards.length ?? 0) > 0 && <>
              <h3 className="trade-form__group-title">{ui.panel.jailCards}</h3>
              {cardChips(proposer?.jailFreeCards ?? [], offerCards, setOfferCards)}
            </>}
          </fieldset>
          <fieldset><legend>{ui.panel.youReceive}</legend>
            <label htmlFor="trade-request-cash">{ui.panel.cashRequested}</label>
            {cashStepper(ui.panel.youReceive, requestCash, setRequestCash, recipientPlayer?.cash ?? 0,
              <input id="trade-request-cash" type="number" min="0" max={recipientPlayer?.cash} step="1" inputMode="numeric" required value={requestCash} onFocus={(event) => event.target.select()} onChange={(event) => setRequestCash(event.target.value)} />)}
            <h3 className="trade-form__group-title">{ui.panel.propertiesRequested}</h3>
            {!recipientPlayer
              ? <p className="trade-form__empty">{ui.panel.choosePlayerFirst}</p>
              : requestList.length
                ? propertyChips(requestList, requestProperties, setRequestProperties)
                : <p className="trade-form__empty">{ui.panel.noPropertiesToRequest}</p>}
            {(recipientPlayer?.jailFreeCards.length ?? 0) > 0 && <>
              <h3 className="trade-form__group-title">{ui.panel.jailCardsRequested}</h3>
              {cardChips(recipientPlayer?.jailFreeCards ?? [], requestCards, setRequestCards)}
            </>}
          </fieldset>
        </div>
        {recipientPlayer && <TradeOutcome game={game} language={language} proposerId={proposerId} recipientId={recipientPlayer.id} offer={{ properties: offerProperties }} request={{ properties: requestProperties }} />}
        <p className="panel__trade-hint">{ui.panel.tradeRestriction}</p>
        {/* Always in view, so that the answer to every change of the offer is seen at once. */}
        <div className="trade-form__footer">
          {/* Not with :empty in the styles: Safari kept the old place, and the answer lay over the button that sends the offer. */}
          <div className="trade-form__reply" data-silent={!answer || undefined}>
            <p className="trade-form__answer" role="status">{answer?.text}</p>
            {answer?.price && (
              <button type="button" className="trade-form__agree" onClick={() => {
                setOfferCash(String(answer.price.offer))
                setRequestCash(String(answer.price.request))
                // This button has done its work and goes; the next step is to send the offer.
                sendRef.current?.focus()
              }}>{answer.action}</button>
            )}
          </div>
          <button ref={sendRef} type="submit" disabled={!recipient || nothingSelected}>{ui.panel.reviewSendOffer}</button>
        </div>
      </form>
    </section>
  )
}
