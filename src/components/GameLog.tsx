import { SPACES } from '../board/spaces'
import type { GameEvent } from '../game/events'
import type { GameState, TradeAssets } from '../game/state'

type GameLogProps = { game: GameState }

function money(amount: number): string {
  return '$' + amount.toLocaleString()
}

function assets(value: TradeAssets): string {
  const parts = [
    ...(value.cash > 0 ? [money(value.cash)] : []),
    ...value.properties.map((index) => SPACES[index]?.name ?? 'Unknown property'),
    ...value.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance card' : 'Community Chest card'),
  ]
  return parts.join(', ') || 'nothing'
}

function describe(event: GameEvent, game: GameState): string {
  const name = (id: number | null) => id === null
    ? 'the Bank'
    : game.players.find((player) => player.id === id)?.name ?? 'Player ' + (id + 1)
  const actor = name(event.actorId)
  switch (event.type) {
    case 'gameStarted': return 'Game started with ' + event.playerIds.map(name).join(', ') + '.'
    case 'diceRolled': return actor + ' rolled ' + event.dice.join(' + ') + ' = ' + event.total +
      (event.doubles ? ' (doubles)' : '') + (event.context === 'jail' ? ' while in Jail' : '') + '.'
    case 'playerMoved': return actor + ' moved from ' + SPACES[event.from].name + ' to ' + SPACES[event.to].name +
      (event.viaCard ? ' by card' : ' (' + event.steps + ' spaces)') +
      (event.passedGo ? ' and collected ' + money(event.salary) + ' for passing GO' : '') + '.'
    case 'propertyPurchased': return actor + ' bought ' + SPACES[event.propertyIndex].name + ' for ' + money(event.price) + '.'
    case 'purchaseDeclined': return actor + ' declined to buy ' + SPACES[event.propertyIndex].name + '.'
    case 'rentPaid': return name(event.debtorId) + ' paid ' + money(event.paid) + ' rent to ' +
      name(event.creditorId) + ' for ' + SPACES[event.propertyIndex].name +
      (event.unpaid ? '; ' + money(event.unpaid) + ' remains unpaid' : '') + '.'
    case 'cashCollected': return actor + ' collected ' + money(event.amount) + (event.reason === 'card' ? ' from a card' : '') + '.'
    case 'payment': return name(event.debtorId) + ' paid ' + money(event.paid) + ' to ' + name(event.creditorId) +
      ' (' + ({ tax: 'tax', card: 'card instruction', bail: 'Jail bail', repair: 'building repairs', other: 'payment' }[event.reason]) + ')' + (event.unpaid ? '; ' + money(event.unpaid) + ' remains unpaid' : '') + '.'
    case 'taxPaid': return actor + ' paid ' + money(event.paid) + ' in ' +
      (event.tax === 'income' ? 'income' : 'luxury') + ' tax' +
      (event.unpaid ? '; ' + money(event.unpaid) + ' remains unpaid' : '') + '.'
    case 'cardDrawn': return actor + ' drew ' + (event.deck === 'chance' ? 'Chance' : 'Community Chest') +
      ': “' + event.cardText + '” — ' + event.outcome
    case 'jail':
      if (event.action === 'sent') return actor + ' was sent to Jail (' + (event.reason === 'threeDoubles' ? 'three consecutive doubles' : event.reason === 'goToJail' ? 'Go To Jail' : event.reason === 'card' ? 'card effect' : event.reason) + ').'
      if (event.action === 'attemptFailed') return actor + ' failed Jail doubles attempt ' + (event.attempt ?? '') + '.'
      if (event.action === 'releasedByDoubles') return actor + ' rolled doubles and left Jail.'
      if (event.action === 'releasedByCard') return actor + ' used a Get Out of Jail Free card.'
      return actor + ' paid ' + money(event.amount ?? 0) + ' bail and left Jail.'
    case 'auction':
      if (event.action === 'started') return 'Auction started for ' + SPACES[event.propertyIndex].name + '.'
      if (event.action === 'bid') return name(event.bidderId ?? null) + ' bid ' + money(event.amount ?? 0) + ' for ' + SPACES[event.propertyIndex].name + '.'
      if (event.action === 'passed') return name(event.bidderId ?? null) + ' passed in the auction for ' + SPACES[event.propertyIndex].name + '.'
      if (event.action === 'won') return name(event.bidderId ?? null) + ' won ' + SPACES[event.propertyIndex].name + ' for ' + money(event.amount ?? 0) + '.'
      return 'Auction for ' + SPACES[event.propertyIndex].name + ' ended without a sale.'
    case 'trade':
      if (event.action === 'proposed') return name(event.proposerId) + ' offered a trade to ' + name(event.recipientId) +
        ': ' + assets(event.offer ?? { cash: 0, properties: [], jailFreeCards: [] }) +
        ' for ' + assets(event.request ?? { cash: 0, properties: [], jailFreeCards: [] }) + '.'
      return name(event.recipientId) + ' ' + event.action + ' the trade from ' + name(event.proposerId) + '.'
    case 'debt':
      if (event.action === 'incurred') return name(event.debtorId) + ' owes ' + name(event.creditorId) + ' ' + money(event.amount) + '.'
      if (event.action === 'settled') return name(event.debtorId) + ' settled a debt of ' + money(event.paid ?? event.amount) + ' to ' + name(event.creditorId) + '.'
      return name(event.debtorId) + ' was declared bankrupt while owing ' + money(event.amount) + ' to ' + name(event.creditorId) + '.'
    case 'bankruptcy': return name(event.debtorId) + ' went bankrupt; ' +
      (event.creditorId === null ? 'assets returned to the Bank' : 'assets transferred to ' + name(event.creditorId)) +
      '. ' + money(event.cashTransferred) + ' cash transferred; properties: ' +
      (event.propertyIndices.map((index) => SPACES[index]?.name ?? 'Unknown property').join(', ') || 'none') +
      '; Get Out of Jail Free cards returned: ' + (event.jailFreeCardsReturned.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') || 'none') + '.';
    case 'propertyFinancing': return actor + ' ' + (event.action === 'mortgaged' ? 'mortgaged ' : 'unmortgaged ') +
      SPACES[event.propertyIndex].name + ' for ' + money(event.amount) + '.'
    case 'buildingChanged': return actor + ' ' +
      (event.action === 'builtHouse' ? 'built a house on ' : event.action === 'builtHotel' ? 'built a hotel on ' : 'sold a building on ') +
      SPACES[event.propertyIndex].name + ' (' + money(event.amount) + ').'
    case 'turnEnded': return 'Turn ended. ' + name(event.nextPlayerId) + ' is next.'
    case 'gameWon': return name(event.winnerId) + ' won the game!'
  }
}

export default function GameLog({ game }: GameLogProps) {
  const events = game.events ?? []
  const latestEvent = events[events.length - 1]
  return (
    <section className="game-log" aria-labelledby="game-log-heading">
      {latestEvent && <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{describe(latestEvent, game)}</p>}
      <div className="game-log__header">
        <h2 id="game-log-heading">Game log</h2>
        <span>{events.length} {events.length === 1 ? 'event' : 'events'}</span>
      </div>
      {events.length === 0 ? (
        <p className="game-log__empty">No recorded actions yet.</p>
      ) : (
        <ol className="game-log__entries" aria-label="Game events in chronological order">
          {events.map((event) => (
            <li className="game-log__entry" key={event.id}>
              <span className="game-log__meta">Turn {event.turn} · #{event.id}</span>
              <p>{describe(event, game)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
