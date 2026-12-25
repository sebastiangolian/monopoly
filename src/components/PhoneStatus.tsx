import type { CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { getAdvice } from '../game/advice'
import type { ComputerTradeProposal } from '../game/ai/trade-proposal'
import { calculateRent, isRentWaived } from '../game/rules'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { houseRuleTexts } from '../i18n/houseRules'
import { getUi, interpolate } from '../i18n/ui'
import AdviceNote from './AdviceNote'
import Dice from './Dice'
import { getDiceRoll, type DiceRoll } from './diceRoll'
import { describeGameEvent } from './GameLog'
import { describeGameLength } from './gameLength'
import { SpaceArt } from './SpaceArt'
import { SpaceIcon } from './SpaceIcon'
import { getSpaceArt } from './spaceIcons'
import TokenFigure from './TokenFigure'
import { isTouchDevice } from './touchDevice'
import { getTurnRecap, type TurnRecapEntry } from './turnRecap'

type PhoneStatusProps = {
  game: GameState
  language: Language
  spaceName: string
  /** The roll to show; the app passes the live roll while a token is still moving. */
  diceRoll?: DiceRoll
  /** Rolls the dice when a person taps them; without it the dice only show the last roll. */
  onRoll?: () => void
  /** Beginners see what a hard computer would do. */
  hints?: boolean
  /** Opens the trade form with the proposal of a hint. */
  onTrade?: (proposal: ComputerTradeProposal) => void
}

/**
 * The table in the middle of a phone board: whose turn it is, a card of the space they stand on,
 * the dice and the latest event. Everyone's cash is in the cards above the board and the actions
 * are in the bar below it.
 */
export default function PhoneStatus({ game, language, spaceName, diceRoll = getDiceRoll(game), onRoll, hints = false, onTrade }: PhoneStatusProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const edition = getEdition(game.editionId)
  const player = game.players[game.current]
  const { dice, rollId } = diceRoll
  const length = describeGameLength(game, language)
  const canRoll = Boolean(onRoll) && game.phase === 'roll' && player.controller !== 'computer'
  // A proposed trade stays private until its recipient opens it. The end of a turn needs no words: the head names the next player.
  // Spaces dealt before the first turn are on the board; who starts is the news.
  const latestEvent = (game.events ?? [])
    .filter((event) => event.type !== 'turnEnded' && event.type !== 'propertiesDealt' && !(event.type === 'trade' && event.action === 'proposed'))
    .at(-1)
  const recap = getTurnRecap(game)
  const startText = (opening?: { playerId: number; total: number }) => opening
    ? interpolate(dictionary.log.startsFirst, { player: game.players.find(({ id }) => id === opening.playerId)?.name ?? '', total: opening.total })
    : ui.panel.gameHasStarted
  // Between turns the dice lie as the last player left them.
  const lastRoll = (game.events ?? []).findLast((event) => event.type === 'diceRolled')?.dice

  return (
    <div className="phone-status">
      <div className="phone-status__head">
        <p className="phone-status__turn">
          <span className="phone-status__token" style={{ background: player.color }} data-player-number={game.current + 1} aria-hidden="true"><TokenFigure index={game.current} /></span>
          <strong>{player.name}</strong>
        </p>
        {length && game.phase !== 'gameOver' && <p className="phone-status__round">{length}</p>}
      </div>
      <SpaceCard game={game} index={player.position} name={spaceName} language={language} money={(amount) => formatCurrency(amount, edition, language)} />
      <div className="phone-status__roll" data-ready={canRoll}>
        <Dice
          solid
          className="phone-status__dice"
          dice={dice}
          resting={lastRoll}
          rollId={rollId}
          label={dice
            ? interpolate(dictionary.accessibility.dice, {
              first: dice[0],
              second: dice[1],
              total: dice[0] + dice[1],
              suffix: dice[0] === dice[1] ? ui.panel.doublesSuffix : '',
            })
            : ui.panel.diceNotRolled}
        />
        {canRoll && <p className="phone-status__roll-hint" aria-hidden="true">{isTouchDevice() ? ui.panel.tapToRoll : ui.panel.clickToRoll}</p>}
        {/* A shortcut for fingers. Keyboards and screen readers use the same action in the action bar. */}
        {canRoll && <button type="button" className="phone-status__roll-target" tabIndex={-1} aria-hidden="true" onClick={onRoll} />}
      </div>
      {/* The two card piles, where the table has room for them. */}
      <div className="phone-status__decks" aria-hidden="true">
        <span className="card-pile card-pile--chance"><SpaceIcon name="chance" /></span>
        <span className="card-pile card-pile--communityChest"><SpaceIcon name="community" /></span>
      </div>
      {recap.length > 0 ? (
        <ul className="phone-status__recap" aria-label={ui.panel.recapTitle}>
          {recap.map((entry) => <RecapRow key={`${entry.event.id}-${entry.playerId}`} game={game} entry={entry} language={language} />)}
        </ul>
      ) : hints && game.phase === 'endTurn' && getAdvice(game) ? (
        // Everybody has just seen the latest event; that there is something to build is easily missed.
        <div className="phone-status__event"><AdviceNote game={game} language={language} onTrade={onTrade} /></div>
      ) : latestEvent && (
        // The cards above the board already name the players, and the pieces show who is a computer.
        <p className="phone-status__event">{latestEvent.type === 'gameStarted' ? startText(latestEvent.opening) : describeGameEvent(latestEvent, game, language, game.events).replaceAll(` 🤖 (${ui.computerPlayer})`, '')}</p>
      )}
    </div>
  )
}

/** One line of the recap: the player's piece and, in a few words, what they did. */
function RecapRow({ game, entry: { playerId, event, paid = 0, colours = [], extra }, language }: { game: GameState; entry: TurnRecapEntry; language: Language }) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const edition = getEdition(game.editionId)
  const index = game.players.findIndex(({ id }) => id === playerId)
  const player = game.players[index]
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const text = (() => {
    // Nothing a player can do matters more to the others.
    if (colours.length > 0) return interpolate(ui.panel.recapOwnsColour, { group: colours.map(({ group }) => ui.colourGroups[group]).join(', ') })
    if (event.type === 'playerMoved') return interpolate(ui.panel.recapMoved, { space: edition.spaces[event.to].space.name })
    if (event.type === 'auction' && event.action === 'won') return interpolate(ui.panel.recapAuction, { space: edition.spaces[event.propertyIndex].space.name, amount: money(event.amount ?? 0) })
    if (event.type === 'rentPaid') return interpolate(ui.panel.recapRent, { amount: money(paid), player: game.players.find(({ id }) => id === event.creditorId)?.name ?? '' })
    if (event.type === 'taxPaid' || (event.type === 'payment' && event.creditorId === null)) return interpolate(ui.panel.recapPaidBank, { amount: money(paid) })
    if (event.type === 'cardDrawn') return interpolate(ui.panel.recapCard, { deck: event.deck === 'chance' ? dictionary.cards.chance : dictionary.cards.communityChest })
    if (event.type === 'jail' && event.action === 'sent') return ui.panel.recapJail
    if (event.type === 'bankruptcy') return ui.panel.recapBankrupt
    if (event.type === 'trade') {
      const [got, from] = playerId === event.proposerId ? [event.request, event.recipientId] : [event.offer, event.proposerId]
      if (got?.properties.length) return interpolate(ui.panel.recapTrade, { assets: got.properties.map((space) => edition.spaces[space].space.name).join(', '), player: game.players.find(({ id }) => id === from)?.name ?? '' })
    }
    // The log's sentence starts with the player, whom the piece shows here.
    const sentence = describeGameEvent(event, game, language, game.events).replaceAll(` 🤖 (${ui.computerPlayer})`, '')
    return sentence.startsWith(`${player.name} `) ? sentence.slice(player.name.length + 1).replace(/\.$/, '') : sentence
  })()
  return (
    <li data-event={event.type} data-extra={extra}>
      <span className="phone-status__token" style={{ background: player.color }} data-player-number={index + 1} aria-hidden="true"><TokenFigure index={index} /></span>
      <span><span className="sr-only">{player.name} </span>{text}</span>
    </li>
  )
}

/** The space the current player stands on, as a small title deed. */
function SpaceCard({ game, index, name, language, money }: { game: GameState; index: number; name: string; language: Language; money: (amount: number) => string }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  const definition = edition.spaces[index]
  const space = definition?.space
  if (!space) return null
  const art = getSpaceArt(space, index)
  const purchasable = space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
  const ownerIndex = game.players.findIndex((player) => player.id === game.owners[index])
  const owner = game.players[ownerIndex]
  const price = purchasable
    ? (edition.pricing.mode === 'custom' ? edition.pricing.prices?.[definition.id] : undefined) ?? space.price
    : 0
  const detail = (() => {
    if (space.type === 'tax') return `${ui.pay} ${money(index === 4 ? edition.economy.incomeTax : edition.economy.luxuryTax)}`
    if (space.type === 'corner' && space.kind === 'freeParking' && game.parkingPot) return `${houseRuleTexts[language].pot}: ${money(game.parkingPot)}`
    if (!purchasable) return null
    if (!owner) return `${ui.purchasePrice}: ${money(price)}`
    if (game.mortgaged.includes(index)) return ui.cardMortgaged
    if (isRentWaived(game, index)) return houseRuleTexts[language].noRent
    // The rent of a roll of one is what the roll is multiplied by.
    if (space.type === 'utility' && !game.dice) return interpolate(ui.cardDiceRent, { multiplier: calculateRent(index, game.owners, 1, game.mortgaged, game.buildings, edition) })
    return `${ui.rent}: ${money(calculateRent(index, game.owners, game.dice ? game.dice[0] + game.dice[1] : 0, game.mortgaged, game.buildings, edition))}`
  })()

  return (
    <div
      className={`phone-space-card phone-space-card--${space.type}${space.type === 'property' ? ` space--group-${space.group}` : ''}`}
      style={owner ? { '--owner-color': owner.color } as CSSProperties : undefined}
    >
      {art && <span className="phone-space-card__icon" aria-hidden="true"><SpaceArt name={art} /></span>}
      <p className="phone-status__space">{name}</p>
      {(owner || detail) && (
        <p className="phone-space-card__detail">
          {owner && <span className="phone-space-card__owner" data-owner-number={ownerIndex + 1}>{owner.name}</span>}
          {detail && <span>{detail}</span>}
        </p>
      )}
    </div>
  )
}
