import type { CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { calculateRent } from '../game/rules'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'
import Dice from './Dice'
import { getDiceRoll, type DiceRoll } from './diceRoll'
import { describeGameEvent } from './GameLog'
import { SpaceIcon } from './SpaceIcon'
import { getSpaceIcon } from './spaceIcons'
import TokenFigure from './TokenFigure'

type PhoneStatusProps = {
  game: GameState
  language: Language
  spaceName: string
  /** The roll to show; the app passes the live roll while a token is still moving. */
  diceRoll?: DiceRoll
  /** Rolls the dice when a person taps them; without it the dice only show the last roll. */
  onRoll?: () => void
}

/**
 * The table in the middle of a phone board: whose turn it is, a card of the space they stand on,
 * the dice and the latest event. Everyone's cash is in the cards above the board and the actions
 * are in the bar below it.
 */
export default function PhoneStatus({ game, language, spaceName, diceRoll = getDiceRoll(game), onRoll }: PhoneStatusProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const edition = getEdition(game.editionId)
  const player = game.players[game.current]
  const { dice, rollId } = diceRoll
  const canRoll = Boolean(onRoll) && game.phase === 'roll' && player.controller !== 'computer'
  // A proposed trade stays private until its recipient opens it.
  const latestEvent = (game.events ?? [])
    .filter((event) => !(game.phase === 'trade' && event.type === 'trade' && event.action === 'proposed'))
    .at(-1)

  return (
    <div className="phone-status">
      <div className="phone-status__head">
        <p className="phone-status__turn">
          <span className="phone-status__token" style={{ background: player.color }} data-player-number={game.current + 1} aria-hidden="true"><TokenFigure index={game.current} /></span>
          <strong>{player.name}</strong>
        </p>
        {game.roundLimit && game.phase !== 'gameOver' && (
          <p className="phone-status__round">{interpolate(ui.roundOf, { round: Math.min(game.round ?? 1, game.roundLimit), limit: game.roundLimit })}</p>
        )}
      </div>
      <SpaceCard game={game} index={player.position} name={spaceName} language={language} money={(amount) => formatCurrency(amount, edition, language)} />
      <div className="phone-status__roll" data-ready={canRoll}>
        <Dice
          solid
          className="phone-status__dice"
          dice={dice}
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
        {canRoll && <p className="phone-status__roll-hint" aria-hidden="true">{ui.panel.tapToRoll}</p>}
        {/* A shortcut for fingers. Keyboards and screen readers use the same action in the action bar. */}
        {canRoll && <button type="button" className="phone-status__roll-target" tabIndex={-1} aria-hidden="true" onClick={onRoll} />}
      </div>
      {/* The two card piles, where the table has room for them. */}
      <div className="phone-status__decks" aria-hidden="true">
        <span className="card-pile card-pile--chance"><SpaceIcon name="chance" /></span>
        <span className="card-pile card-pile--communityChest"><SpaceIcon name="community" /></span>
      </div>
      {/* The cards above the board already name the players, and the pieces show who is a computer. */}
      {latestEvent && <p className="phone-status__event">{latestEvent.type === 'gameStarted' ? ui.panel.gameHasStarted : describeGameEvent(latestEvent, game, language).replaceAll(` 🤖 (${ui.computerPlayer})`, '')}</p>}
    </div>
  )
}

/** The space the current player stands on, as a small title deed. */
function SpaceCard({ game, index, name, language, money }: { game: GameState; index: number; name: string; language: Language; money: (amount: number) => string }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  const definition = edition.spaces[index]
  const space = definition?.space
  if (!space) return null
  const icon = getSpaceIcon(space)
  const purchasable = space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
  const ownerIndex = game.players.findIndex((player) => player.id === game.owners[index])
  const owner = game.players[ownerIndex]
  const price = purchasable
    ? (edition.pricing.mode === 'custom' ? edition.pricing.prices?.[definition.id] : undefined) ?? space.price
    : 0
  const detail = (() => {
    if (space.type === 'tax') return `${ui.pay} ${money(index === 4 ? edition.economy.incomeTax : edition.economy.luxuryTax)}`
    if (!purchasable) return null
    if (!owner) return `${ui.purchasePrice}: ${money(price)}`
    if (game.mortgaged.includes(index)) return ui.mortgaged
    if (space.type === 'utility' && !game.dice) return ui.rentDependsDice
    return `${ui.rent}: ${money(calculateRent(index, game.owners, game.dice ? game.dice[0] + game.dice[1] : 0, game.mortgaged, game.buildings, edition))}`
  })()

  return (
    <div
      className={`phone-space-card phone-space-card--${space.type}${space.type === 'property' ? ` space--group-${space.group}` : ''}`}
      style={owner ? { '--owner-color': owner.color } as CSSProperties : undefined}
    >
      {icon && <span className="phone-space-card__icon" aria-hidden="true"><SpaceIcon name={icon} /></span>}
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
