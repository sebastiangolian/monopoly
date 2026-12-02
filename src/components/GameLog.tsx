import { SPACES } from '../board/spaces'
import { CARDS } from '../game/cards'
import type { GameEvent } from '../game/events'
import type { GameState, TradeAssets } from '../game/state'
import { getDictionary, type Language } from '../i18n'

type GameLogProps = { game: GameState; language?: Language }

function money(amount: number, locale: string): string {
  return '$' + amount.toLocaleString(locale)
}

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (_, key: string) => String(values[key] ?? ''))
}

function describe(event: GameEvent, game: GameState, language: Language): string {
  const t = getDictionary(language).log
  const locale = language === 'pl' ? 'pl-PL' : language === 'es' ? 'es-ES' : 'en-US'
  const name = (id: number | null) => id === null
    ? getDictionary(language).common.bank
    : game.players.find((player) => player.id === id)?.name ?? getDictionary(language).common.player + ' ' + (id + 1)
  const actor = name(event.actorId)
  const property = (index: number) => SPACES[index]?.name ?? getDictionary(language).common.unknownProperty
  const amount = (value: number) => money(value, locale)
  const labels: Record<string, string> = language === 'pl' ? {
    tax: 'podatek', paymentCard: 'instrukcja karty', bail: 'kaucja', repair: 'naprawy budynków', other: 'płatność',
    income: 'dochodowy', luxury: 'luksusowy', goToJail: 'pole Idź do więzienia',
    threeDoubles: 'trzy kolejne dublety', doubles: 'dublet', card: 'efekt karty', cardSource: ' z karty', accepted: 'zaakceptował', rejected: 'odrzucił',
    mortgaged: 'zastawia', unmortgaged: 'wykupuje z hipoteki', builtHouse: 'buduje dom na',
    builtHotel: 'buduje hotel na', soldBuilding: 'sprzedaje budynek na',
  } : language === 'es' ? {
    tax: 'impuesto', paymentCard: 'instrucción de carta', bail: 'fianza', repair: 'reparaciones', other: 'pago',
    income: 'sobre la renta', luxury: 'de lujo', goToJail: 'casilla Ir a la cárcel',
    threeDoubles: 'tres dobles consecutivos', doubles: 'dobles', card: 'efecto de carta', cardSource: ' de una carta', accepted: 'aceptó', rejected: 'rechazó',
    mortgaged: 'hipotecó', unmortgaged: 'deshipotecó', builtHouse: 'construyó una casa en',
    builtHotel: 'construyó un hotel en', soldBuilding: 'vendió un edificio en',
  } : {
    tax: 'tax', paymentCard: 'card instruction', bail: 'Jail bail', repair: 'building repairs', other: 'payment',
    income: 'income', luxury: 'luxury', goToJail: 'Go To Jail',
    threeDoubles: 'three consecutive doubles', doubles: 'doubles', card: 'card effect', cardSource: ' from a card', accepted: 'accepted', rejected: 'rejected',
    mortgaged: 'mortgaged', unmortgaged: 'unmortgaged', builtHouse: 'built a house on',
    builtHotel: 'built a hotel on', soldBuilding: 'sold a building on',
  }
  const assets = (value: TradeAssets) => [
    ...(value.cash > 0 ? [amount(value.cash)] : []),
    ...value.properties.map(property),
    ...value.jailFreeCards.map((deck) => deck === 'chance' ? getDictionary(language).cards.chance : getDictionary(language).cards.communityChest),
  ].join(', ') || getDictionary(language).common.nothing
  const render = (key: keyof typeof t, values: Record<string, string | number> = {}) =>
    interpolate(t[key], values)
  switch (event.type) {
    case 'gameStarted': return render('gameStarted', { players: event.playerIds.map(name).join(', ') })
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
    case 'purchaseDeclined': return render('purchaseDeclined', { player: actor, property: property(event.propertyIndex) })
    case 'rentPaid': return render('rentPaid', { debtor: name(event.debtorId), creditor: name(event.creditorId), property: property(event.propertyIndex), amount: amount(event.paid), unpaid: event.unpaid ? '; ' + amount(event.unpaid) : '' })
    case 'cashCollected': return render('cashCollected', { player: actor, amount: amount(event.amount), reason: event.reason === 'card' ? labels.cardSource : '' })
    case 'payment': return render('payment', { debtor: name(event.debtorId), creditor: name(event.creditorId), amount: amount(event.paid), reason: event.reason === 'card' ? labels.paymentCard : labels[event.reason], unpaid: event.unpaid ? '; ' + amount(event.unpaid) : '' })
    case 'taxPaid': return render('taxPaid', { player: actor, amount: amount(event.paid), tax: labels[event.tax], unpaid: event.unpaid ? '; ' + amount(event.unpaid) : '' })
    case 'cardDrawn': return render('cardDrawn', { player: actor, deck: event.deck === 'chance' ? getDictionary(language).cards.chance : getDictionary(language).cards.communityChest, card: CARDS[event.deck][event.cardId]?.text ?? '' })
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
      return render('tradeResponded', { proposer: name(event.proposerId), recipient: name(event.recipientId), action: labels[event.action] })
    case 'debt':
      if (event.action === 'incurred') return render('debtIncurred', { debtor: name(event.debtorId), creditor: name(event.creditorId), amount: amount(event.amount) })
      if (event.action === 'settled') return render('debtSettled', { debtor: name(event.debtorId), creditor: name(event.creditorId), amount: amount(event.paid ?? event.amount) })
      return render('debtBankrupt', { debtor: name(event.debtorId), creditor: name(event.creditorId), amount: amount(event.amount) })
    case 'bankruptcy': return render('bankruptcy', {
      player: name(event.debtorId),
      destination: event.creditorId === null
        ? (language === 'pl' ? 'majątek wraca do banku' : language === 'es' ? 'los bienes vuelven al banco' : 'assets returned to the Bank')
        : (language === 'pl' ? 'majątek przekazany graczowi ' : language === 'es' ? 'bienes transferidos a ' : 'assets transferred to ') + name(event.creditorId),
      cash: amount(event.cashTransferred),
      properties: event.propertyIndices.map(property).join(', ') || getDictionary(language).common.none,
      cards: event.jailFreeCardsReturned.map((deck) => deck === 'chance' ? getDictionary(language).cards.chance : getDictionary(language).cards.communityChest).join(', ') || getDictionary(language).common.none,
    })
    case 'propertyFinancing': return render('propertyFinancing', { player: actor, action: labels[event.action], property: property(event.propertyIndex), amount: amount(event.amount) })
    case 'buildingChanged': return render('buildingChanged', { player: actor, action: labels[event.action], property: property(event.propertyIndex), amount: amount(event.amount) })
    case 'turnEnded': return render('turnEnded', { player: name(event.nextPlayerId) })
    case 'gameWon': return render('gameWon', { player: name(event.winnerId) })
  }
}

export default function GameLog({ game, language = 'en' }: GameLogProps) {
  const events = game.events ?? []
  const latestEvent = events[events.length - 1]
  const t = getDictionary(language).log
  return (
    <section className="game-log" aria-labelledby="game-log-heading">
      {latestEvent && <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{describe(latestEvent, game, language)}</p>}
      <div className="game-log__header">
        <h2 id="game-log-heading">{t.title}</h2>
        <span>{events.length} {events.length === 1 ? t.event : t.events}</span>
      </div>
      {events.length === 0 ? (
        <p className="game-log__empty">{t.empty}</p>
      ) : (
        <ol className="game-log__entries" aria-label={t.chronological}>
          {events.map((event) => (
            <li className="game-log__entry" key={event.id}>
              <span className="game-log__meta">{getDictionary(language).common.turn} {event.turn} · #{event.id}</span>
              <p>{describe(event, game, language)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
