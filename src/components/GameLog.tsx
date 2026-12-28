import { useEffect, useRef, useState } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { GameEvent } from '../game/events'
import type { GameState, TradeAssets } from '../game/state'
import { getDictionary, type Language } from '../i18n'
import { getCardText } from '../i18n/cardText'
import { getUi } from '../i18n/ui'
import { changePlayerTexts } from '../i18n/changePlayer'
import { getHeadStart } from '../game/headStart'
import { headStartTexts } from '../i18n/headStart'
import { finishNowTexts } from '../i18n/finishNow'
import { playTimeTexts } from '../i18n/playTime'
import { undoTexts } from '../i18n/undo'
import { houseRuleTexts } from '../i18n/houseRules'
import { logFilterTexts } from '../i18n/logFilter'
import { buildingRun } from './buildingRun'
import { eventPlayers } from './eventPlayers'
import { getMoneyMove } from './moneyMove'
import { SpaceArt } from './SpaceArt'
import TabIcon from './TabIcon'
import { Piece } from './TokenFigure'

type GameLogProps = { game: GameState; language?: Language }

/** The log is drawn again with every move, also on a closed tab, and a long game has thousands of entries. */
export const LOG_PAGE_SIZE = 100
/** A shorter log fits on a screen or two and needs no filter. */
const FILTER_FROM = 15

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (_, key: string) => String(values[key] ?? ''))
}

/** `together` holds the events told in one sentence with this one, as houses built with one tap. */
export function describeGameEvent(event: GameEvent, game: GameState, language: Language, together: readonly GameEvent[] = [event]): string {
  const edition = getEdition(game.editionId)
  const t = getDictionary(language).log
  const money = (value: number) => formatCurrency(value, edition, language)
  const name = (id: number | null) => id === null
    ? getDictionary(language).common.bank
    : game.players.find((candidate) => candidate.id === id)?.name ?? `${getDictionary(language).common.player} ${id + 1}`
  // The bank is not a player: each language has its own words for paying it.
  const toCreditor = (id: number | null) => id === null ? t.toBank : interpolate(t.toPlayer, { player: name(id) })
  const actor = name(event.actorId)
  const property = (index: number) => edition.spaces[index]?.space.name ?? getDictionary(language).common.unknownProperty
  const amount = (value: number) => money(value)
  const labels: Record<string, string> = {
    tax: t.paymentTax, card: t.jailReasonCard, paymentCard: t.paymentCard,
    bail: t.paymentBail, repair: t.paymentRepair, other: t.paymentOther,
    income: t.taxIncome, luxury: t.taxLuxury, goToJail: t.jailReasonGoToJail,
    threeDoubles: t.jailReasonThreeDoubles, doubles: t.jailReasonDoubles,
    accepted: t.tradeAccepted, rejected: t.tradeRejected,
    mortgaged: t.propertyMortgaged, unmortgaged: t.propertyUnmortgaged,
    builtHouse: t.buildingBuiltHouse, builtHotel: t.buildingBuiltHotel, soldBuilding: t.buildingSold,
    cardSource: t.cardSource,
  }
  const assets = (value: TradeAssets) => [
    ...(value.cash > 0 ? [amount(value.cash)] : []),
    ...value.properties.map(property),
    ...value.jailFreeCards.map((deck) => deck === 'chance' ? getDictionary(language).cards.chance : getDictionary(language).cards.communityChest),
  ].join(', ') || getDictionary(language).common.nothing
  const render = (key: keyof typeof t, values: Record<string, string | number> = {}) =>
    interpolate(t[key], values)
  switch (event.type) {
    case 'gameStarted': return render('gameStarted', { players: event.playerIds.map(name).join(', ') }) +
      (event.opening ? ' ' + render('startsFirst', { player: name(event.opening.playerId), total: event.opening.total }) : '') +
      (event.headStart?.length ? ' ' + interpolate(headStartTexts[language].log, { amount: amount(getHeadStart(getEdition(game.editionId))), players: event.headStart.map(name).join(', ') }) : '')
    case 'propertiesDealt': return interpolate(houseRuleTexts[language].dealt, { player: actor, properties: event.propertyIndices.map(property).join(', ') })
    case 'diceRolled': return render('diceRolled', {
      player: actor, dice: event.dice.join(' + '), total: event.total,
      suffix: (event.doubles ? ' (' + getDictionary(language).game.doubles + ')' : '') +
        (event.context === 'jail' ? ' (' + getDictionary(language).game.jail + ')' : ''),
    })
    case 'playerMoved': return render('playerMoved', {
      player: actor, from: property(event.from), to: property(event.to),
      detail: event.viaCard ? '' : ' (' + event.steps + ')',
      salary: event.passedGo ? ' + ' + amount(event.salary) : '',
    })
    case 'propertyPurchased': return render('propertyPurchased', { player: actor, property: property(event.propertyIndex), amount: amount(event.price) })
    case 'rentWaived': return interpolate(houseRuleTexts[language].rentWaived, { player: actor, owner: name(event.ownerId), property: property(event.propertyIndex) })
    case 'purchaseDeclined': return event.firstLap
      ? interpolate(houseRuleTexts[language].notYet, { player: actor, property: property(event.propertyIndex), start: property(0) })
      : event.cannotAfford
      ? interpolate(houseRuleTexts[language].cannotAfford, { player: actor, property: property(event.propertyIndex) })
      : render('purchaseDeclined', { player: actor, property: property(event.propertyIndex) })
    case 'rentPaid': return render('rentPaid', { debtor: name(event.debtorId), creditor: name(event.creditorId), property: property(event.propertyIndex), amount: amount(event.paid), unpaid: event.unpaid ? interpolate(t.unpaid, { amount: amount(event.unpaid) }) : '' })
    case 'cashCollected': return render('cashCollected', { player: actor, amount: amount(event.amount), reason: event.reason === 'card' ? labels.cardSource : event.reason === 'parking' ? houseRuleTexts[language].fromPot : '' })
    case 'payment': return render('payment', { debtor: name(event.debtorId), toCreditor: toCreditor(event.creditorId), amount: amount(event.paid), reason: event.reason === 'card' ? labels.paymentCard : labels[event.reason], unpaid: event.unpaid ? interpolate(t.unpaid, { amount: amount(event.unpaid) }) : '' })
    case 'taxPaid': return render('taxPaid', { player: actor, amount: amount(event.paid), tax: labels[event.tax], unpaid: event.unpaid ? interpolate(t.unpaid, { amount: amount(event.unpaid) }) : '' })
    case 'cardDrawn': return render('cardDrawn', { player: actor, deck: event.deck === 'chance' ? getDictionary(language).cards.chance : getDictionary(language).cards.communityChest, card: getCardText(edition, event.deck, event.cardId, language) })
    case 'jail':
      if (event.action === 'sent') return render('jailSent', { player: actor, reason: labels[event.reason] })
      if (event.action === 'attemptFailed') return render('jailAttemptFailed', { player: actor, attempt: event.attempt ?? '' })
      if (event.action === 'releasedByDoubles') return render('jailReleasedDoubles', { player: actor })
      if (event.action === 'releasedByCard') return render('jailReleasedCard', { player: actor })
      return render('jailBailPaid', { player: actor, amount: amount(event.amount ?? 0) })
    case 'auction':
      if (event.action === 'started') return render('auctionStarted', { property: property(event.propertyIndex) })
      if (event.action === 'bid') return render('auctionBid', { player: name(event.bidderId ?? null), property: property(event.propertyIndex), amount: amount(event.amount ?? 0) })
      if (event.action === 'passed') return render('auctionPassed', { player: name(event.bidderId ?? null), property: property(event.propertyIndex) })
      if (event.action === 'won') return render('auctionWon', { player: name(event.bidderId ?? null), property: property(event.propertyIndex), amount: amount(event.amount ?? 0) })
      return render('auctionNoSale', { property: property(event.propertyIndex) })
    case 'trade':
      if (event.action === 'proposed') return render('tradeProposed', { proposer: name(event.proposerId), recipient: name(event.recipientId), offer: assets(event.offer ?? { cash: 0, properties: [], jailFreeCards: [] }), request: assets(event.request ?? { cash: 0, properties: [], jailFreeCards: [] }) })
      // What changed hands matters more than why; saves from before it was kept have only the answer.
      if (event.action === 'accepted' && event.offer && event.request) {
        const empty = (value: TradeAssets) => value.cash === 0 && value.properties.length === 0 && value.jailFreeCards.length === 0
        const [given, giver, taker] = empty(event.request) ? [event.offer, event.proposerId, event.recipientId] : [event.request, event.recipientId, event.proposerId]
        if (empty(event.offer) || empty(event.request)) return render('tradeOneSided', { giver: name(giver), taker: name(taker), assets: assets(given) })
        return render('tradeSettled', { proposer: name(event.proposerId), recipient: name(event.recipientId), offer: assets(event.offer), request: assets(event.request) })
      }
      return render('tradeResponded', {
        proposer: name(event.proposerId), recipient: name(event.recipientId), action: labels[event.action],
        reason: event.reason === 'monopolyRisk' ? t.tradeReasonMonopolyRisk : event.reason === 'favourable' ? t.tradeReasonFavourable : event.reason === 'unfavourable' ? t.tradeReasonUnfavourable : '',
      })
    case 'debt':
      if (event.action === 'incurred') return render('debtIncurred', { debtor: name(event.debtorId), toCreditor: toCreditor(event.creditorId), amount: amount(event.amount) })
      if (event.action === 'settled') return render('debtSettled', { debtor: name(event.debtorId), toCreditor: toCreditor(event.creditorId), amount: amount(event.paid ?? event.amount) })
      return render('debtBankrupt', { debtor: name(event.debtorId), toCreditor: toCreditor(event.creditorId), amount: amount(event.amount) })
    case 'bankruptcy': return render('bankruptcy', {
      player: name(event.debtorId),
      destination: event.creditorId === null ? t.bankruptcyToBank : interpolate(t.bankruptcyToPlayer, { player: name(event.creditorId) }),
      cash: amount(event.cashTransferred),
      properties: event.propertyIndices.map(property).join(', ') || getDictionary(language).common.none,
      cards: event.jailFreeCardsReturned.map((deck) => deck === 'chance' ? getDictionary(language).cards.chance : getDictionary(language).cards.communityChest).join(', ') || getDictionary(language).common.none,
    })
    case 'propertyFinancing': return render('propertyFinancing', { player: actor, action: labels[event.action], property: property(event.propertyIndex), amount: amount(event.amount) })
    case 'buildingChanged': {
      const run = buildingRun(together, event)
      const soldAll = event.action === 'soldBuilding' && (run.length > 1 || (event.nextLevel === null && event.previousLevel !== 1))
      const action = soldAll ? t.buildingsSold : run.length < 2 ? labels[event.action] : event.action === 'builtHotel' ? t.buildingBuiltHotels : t.buildingBuiltHouses
      return render('buildingChanged', {
        player: actor, action, amount: amount(run.reduce((sum, built) => sum + built.amount, 0)),
        property: new Intl.ListFormat(language).format(run.map((built) => property(built.propertyIndex))),
      })
    }
    case 'lastRound': return event.reason === 'agreed' ? finishNowTexts[language].agreed : playTimeTexts[language].log
    case 'undone': return interpolate(undoTexts[language].log, { player: actor })
    case 'playerChanged': {
      const texts = changePlayerTexts[language]
      const text = event.controller !== event.previousController
        ? event.controller === 'computer' ? texts.logComputer : texts.logPerson
        : event.name !== event.previousName ? texts.logRenamed : texts.logLevel
      // The other lines carry the new name, so a new name is told also when somebody else plays.
      const sentences = event.name !== event.previousName && text !== texts.logRenamed ? [text, texts.logRenamed] : [text]
      return interpolate(sentences.join(' '), { name: event.name, previous: event.previousName })
    }
    case 'turnEnded': return render('turnEnded', { player: name(event.nextPlayerId) })
    case 'gameWon': return render('gameWon', { player: name(event.winnerId) })
  }
}

/** Whose piece stands beside an event: who acted, else whom it is about, else nobody. */
function getEventSeat(event: GameEvent, game: GameState): number {
  return game.players.findIndex(({ id }) => id === (event.actorId ?? eventPlayers(event).find((player) => typeof player === 'number')))
}

function LogEntry({ event, game, language, startsTurn }: { event: GameEvent; game: GameState; language: Language; startsTurn: boolean }) {
  const { computerPlayer } = getUi(language)
  const seat = getEventSeat(event, game)
  const player = game.players[seat]
  const move = getMoneyMove(event)
  const sign = !move || !player ? null : move.to === player.id ? '+' : move.from === player.id ? '−' : null
  const computers = event.type === 'gameStarted' ? game.players.filter(({ controller }) => controller === 'computer').map(({ name }) => name) : []
  return (
    <li className={`game-log__entry${startsTurn ? ' game-log__entry--turn' : ''}`} data-actor={event.actorId ?? undefined}>
      {/* A new turn has its number in view; the entries under it keep theirs for screen readers. */}
      <span className={`game-log__meta${startsTurn ? '' : ' sr-only'}`}>
        {getDictionary(language).common.turn} {event.turn}<span className="sr-only"> · #{event.id}{player?.controller === 'computer' && ` · ${computerPlayer}`}</span>
      </span>
      {player
        ? <Piece className="game-log__token" seat={seat} color={player.color} computer={player.controller === 'computer'} aria-hidden="true" />
        : <span className="game-log__table" aria-hidden="true">{event.type === 'gameStarted' ? <SpaceArt name="go" /> : <TabIcon name="game" />}</span>}
      <p>{describeGameEvent(event, game, language)}{computers.length > 0 && <span className="sr-only"> {computerPlayer}: {computers.join(', ')}.</span>}</p>
      {/* The sentence says it as well: this column is for the eyes. */}
      {move && sign && <span className={`game-log__amount game-log__amount--${sign === '+' ? 'gain' : 'loss'}`} aria-hidden="true">{sign}{formatCurrency(move.amount, getEdition(game.editionId), language)}</span>}
    </li>
  )
}

export default function GameLog({ game, language = 'en' }: GameLogProps) {
  const t = getDictionary(language).log
  const [shown, setShown] = useState(LOG_PAGE_SIZE)
  const [filter, setFilter] = useState<{ game: string; playerId: number } | null>(null)
  // Another window can start a new game under an open log: its players are not the ones that were filtered.
  const gameKey = game.players.map(({ id, name }) => `${id} ${name}`).join(' ')
  const playerId = filter?.game === gameKey ? filter.playerId : null
  const setPlayerId = (id: number | null) => setFilter(id === null ? null : { game: gameKey, playerId: id })
  const all = game.events ?? []
  const filters = all.length >= FILTER_FROM
  const events = filters && playerId !== null ? all.filter((event) => eventPlayers(event).includes(playerId)) : all
  const earlier = Math.max(0, events.length - shown)
  // Reading goes on at the first of the entries that were added; the button may be gone.
  const lastEntryRef = useRef<Element | null>(null)
  useEffect(() => {
    const added = lastEntryRef.current?.nextElementSibling
    lastEntryRef.current = null
    if (!(added instanceof HTMLElement)) return
    added.tabIndex = -1
    added.focus({ preventScroll: true })
  }, [shown])
  return (
    <section className="game-log" aria-labelledby="game-log-heading">
      <div className="game-log__header">
        <h2 id="game-log-heading">{t.title}</h2>
        <span>{events.length} {{ one: t.event, few: t.eventsFew }[new Intl.PluralRules(language).select(events.length) as 'one' | 'few'] ?? t.events}</span>
      </div>
      {filters && (
        <div className="game-log__filter" role="group" aria-label={logFilterTexts[language].label}>
          <button type="button" aria-pressed={playerId === null} onClick={() => { setPlayerId(null); setShown(LOG_PAGE_SIZE) }}>{logFilterTexts[language].everyone}</button>
          {game.players.map((player, index) => (
            <button key={player.id} type="button" className="game-log__filter-player" aria-pressed={playerId === player.id} aria-label={player.name} title={player.name} onClick={() => { setPlayerId(player.id); setShown(LOG_PAGE_SIZE) }}>
              <Piece seat={index} color={player.color} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      {events.length === 0 ? (
        <p className="game-log__empty">{t.empty}</p>
      ) : (
        // Newest first: the latest action is at the top without scrolling.
        <ol className="game-log__entries" aria-label={t.newestFirst} reversed start={events.length}>
          {events.slice(earlier).reverse().map((event, index, shownEvents) => (
            <LogEntry key={event.id} event={event} game={game} language={language} startsTurn={shownEvents[index - 1]?.turn !== event.turn} />
          ))}
          {earlier > 0 && (
            <li className="game-log__earlier">
              <button type="button" onClick={(event) => {
                lastEntryRef.current = event.currentTarget.closest('li')?.previousElementSibling ?? null
                setShown((count) => count + LOG_PAGE_SIZE)
              }}>{interpolate(t.showEarlier, { count: earlier })}</button>
            </li>
          )}
        </ol>
      )}
    </section>
  )
}
