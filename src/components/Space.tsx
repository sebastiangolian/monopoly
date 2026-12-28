import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { getOwnerInitials } from './ownerInitials'
import { getLineWidths, getPhoneSpaceLabel, isShortened } from './phoneSpaceLabel'
import { useSpaceMotion } from './spaceMotion'
import { createPortal } from 'react-dom'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { BoardSpace } from '../board/types'
import type { GameState, Player, PropertyDevelopment } from '../game/state'
import { HOUSE_COST_BY_GROUP, PROPERTY_RENT, RAILROAD_RENT, UTILITY_MULTIPLIERS } from '../game/rents'
import { getVisitors } from '../game/reach'
import { calculateRent, isRentWaived } from '../game/rules'
import { getRentEarned } from '../game/statistics'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { houseRuleTexts } from '../i18n/houseRules'
import { reachTexts } from '../i18n/reach'
import { getUi, interpolate } from '../i18n/ui'
import BuildingIcon from './BuildingIcon'
import BackToClose from './BackToClose'
import PropertyActions from './PropertyActions'
import TabIcon from './TabIcon'
import { canAskForProperty, ownsWholeColour, type ChangeGame } from './propertyMoves'
import { getSpaceArt } from './spaceIcons'
import TokenFigure, { ComputerMark, Piece } from './TokenFigure'
import { SpaceArt, type SpaceArtName } from './SpaceArt'

export type BoardSide = 'bottom' | 'left' | 'top' | 'right' | 'corner'

type PurchasableSpace = Extract<BoardSpace, { type: 'property' | 'railroad' | 'utility' }>

type SpaceProps = {
  space: BoardSpace
  index: number
  side: BoardSide
  style: CSSProperties
  game: GameState
  /** The money to show on Free Parking. */
  pot?: number
  tokens?: readonly Player[]
  activePlayerId?: number
  movingPlayerId?: number | null
  language?: Language
  /** Lets the acting person build and mortgage from the details; left out while the board is moving. */
  onChangeGame?: ChangeGame
  /** Opens the trade form for a property of another player. */
  onAskForProperty?: (index: number) => void
}

function details(space: BoardSpace, index: number, language: Language, game: GameState, pot = 0): { art?: SpaceArtName; note?: string; notePrefix?: string } {
  const edition = getEdition(game.editionId)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const id = edition.spaces[index]?.id
  const price = edition.pricing.mode === 'custom' && id && edition.pricing.prices?.[id] !== undefined ? edition.pricing.prices[id] : 'price' in space ? space.price : 0
  const t = getUi(language)
  const art = getSpaceArt(space, index)
  switch (space.type) {
    case 'property':
    case 'railroad':
    case 'utility': return { art, note: money(price) }
    // The house rule: money waits here for whoever lands on it.
    case 'corner': return space.kind === 'freeParking' && pot > 0 ? { art, note: money(pot) } : { art }
    case 'tax': return { art, notePrefix: t.pay, note: money(index === 4 ? edition.economy.incomeTax : edition.economy.luxuryTax) }
    default: return { art }
  }
}

function buildingLabel(development: PropertyDevelopment, language: Language): string {
  const t = getUi(language)
  return development === 'hotel' ? t.hotel : `${development} ${development === 1 ? t.house : t.houses}`
}

function isPurchasable(space: BoardSpace): space is PurchasableSpace {
  return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
}

export function shouldDismissDialogOnSwipe(startY: number, startX: number, endY: number, endX: number, scrollTop: number): boolean {
  const deltaY = endY - startY
  const deltaX = Math.abs(endX - startX)
  return scrollTop <= 0 && deltaY > 80 && deltaY > deltaX * 1.25
}

/** A deliberate sideways swipe moves to the next (left) or previous (right) property. */
export function getSwipeStep(startY: number, startX: number, endY: number, endX: number): 1 | -1 | null {
  const deltaX = endX - startX
  if (Math.abs(deltaX) < 60 || Math.abs(deltaX) < Math.abs(endY - startY) * 1.5) return null
  return deltaX < 0 ? 1 : -1
}

/** The nearest space that can be bought, going round the board in the given direction. */
export function getNeighbourProperty(spaces: readonly BoardSpace[], index: number, direction: 1 | -1): number {
  let next = index
  do next = (next + direction + spaces.length) % spaces.length
  while (!isPurchasable(spaces[next]) && next !== index)
  return next
}

export function restoreDialogTriggerFocus(trigger: Pick<HTMLElement, 'focus'> | null): void {
  trigger?.focus()
}

export function handleDialogKeyDown(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>,
  dialog: HTMLElement,
  activeElement: Element | null,
  onClose: () => void,
): void {
  if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
  if (event.key !== 'Tab') return
  const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ))
  if (focusable.length === 0) { event.preventDefault(); dialog.focus(); return }
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (activeElement === dialog) {
    event.preventDefault()
    if (event.shiftKey) last.focus()
    else first.focus()
  } else if (event.shiftKey && activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function RentTable({ space, index, edition, language = 'en', currentLevel }: { space: PurchasableSpace; index: number; edition: ReturnType<typeof getEdition>; language?: Language; /** The row that applies now: houses built, or railroads and utilities owned. */ currentLevel?: number }) {
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const t = getUi(language)
  if (space.type === 'property') {
    const spaceId = edition.spaces[index]?.id
    const rents = edition.pricing.mode === 'custom' ? (spaceId ? edition.pricing.propertyRents[spaceId] : undefined) : PROPERTY_RENT[index]
    return rents ? (
      <table className="space-dialog__rent-table">
        <thead><tr><th>{t.level}</th><th>{t.rent}</th></tr></thead>
        <tbody>
          {t.propertyRentLevels.map((level, index) => (
            <tr key={level} className={index === currentLevel ? 'is-current' : undefined}><td>{level}</td><td>{money(rents[index])}</td></tr>
          ))}
        </tbody>
      </table>
    ) : <p>{t.noRentTable}</p>
  }
  if (space.type === 'railroad') {
    return (
      <table className="space-dialog__rent-table">
        <thead><tr><th>{t.railroadCount}</th><th>{t.rent}</th></tr></thead>
        <tbody>{(edition.pricing.mode === 'custom' ? edition.pricing.railroadRents : RAILROAD_RENT).map((rent, index) => (
          <tr key={rent} className={index === currentLevel ? 'is-current' : undefined}><td>{index + 1}</td><td>{money(rent)}</td></tr>
        ))}</tbody>
      </table>
    )
  }
  return (
    <table className="space-dialog__rent-table">
      <thead><tr><th>{t.utilityCount}</th><th>{t.diceMultiplier}</th></tr></thead>
      <tbody>{(edition.pricing.mode === 'custom' ? edition.pricing.utilityMultipliers : UTILITY_MULTIPLIERS).map((multiplier, index) => (
        <tr key={multiplier} className={index === currentLevel ? 'is-current' : undefined}><td>{index + 1}</td><td>×{multiplier}</td></tr>
      ))}</tbody>
    </table>
  )
}

export function PropertyDialog({ space, index, game, onClose, onShow, dialogRef, language = 'en', onChangeGame, onAskForProperty }: {
  space: PurchasableSpace
  index: number
  game: GameState
  onClose: () => void
  /** Shows another property in the same dialog; without it the neighbour buttons are left out. */
  onShow?: (index: number) => void
  dialogRef: RefObject<HTMLElement | null>
  language?: Language
  onChangeGame?: ChangeGame
  /** Opens the trade form for a property of another player. */
  onAskForProperty?: (index: number) => void
}) {
  const t = getUi(language)
  const touchStartY = useRef<number | null>(null)
  const touchStartX = useRef<number | null>(null)
  const edition = getEdition(game.editionId)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const ownerId = game.owners[index]
  const owner = game.players.find((player) => player.id === ownerId)
  const mortgaged = game.mortgaged.includes(index)
  const development = game.buildings[index]
  const sameKindOwned = Object.entries(game.owners).filter(([position, id]) => id === ownerId && getEdition(game.editionId).spaces[Number(position)]?.space.type === space.type).length
  const currentLevel = ownerId === undefined || mortgaged ? undefined
    : space.type === 'property' ? (development === 'hotel' ? 5 : development ?? 0)
      : sameKindOwned - 1
  const diceTotal = game.dice ? game.dice[0] + game.dice[1] : null
  const currentRent = calculateRent(index, game.owners, diceTotal ?? 0, game.mortgaged, game.buildings, getEdition(game.editionId))
  const earned = getRentEarned(game, index)
  const visitors = getVisitors(game, index)
  const spaceId = edition.spaces[index]?.id
  const price = edition.pricing.mode === 'custom' && spaceId && edition.pricing.prices?.[spaceId] !== undefined
    ? edition.pricing.prices[spaceId]
    : space.price
  const mortgageOverride = edition.pricing.mode === 'custom' && spaceId ? edition.pricing.mortgageValues?.[spaceId] : undefined
  const mortgageAmount = price * edition.mortgage.valueRatio
  const mortgage = mortgageOverride ?? (edition.mortgage.rounding === 'floor'
    ? Math.floor(mortgageAmount)
    : edition.mortgage.rounding === 'ceil' ? Math.ceil(mortgageAmount) : Math.round(mortgageAmount))
  const boardSpaces = edition.spaces.map((entry) => entry.space)
  const previous = getNeighbourProperty(boardSpaces, index, -1)
  const next = getNeighbourProperty(boardSpaces, index, 1)
  const currentRentLabel = ownerId === undefined
    ? money(0)
    : mortgaged
      ? money(0) + ' (' + t.mortgaged + ')'
      : isRentWaived(game, index) ? houseRuleTexts[language].ownerInJail
      : space.type === 'utility' && diceTotal === null
        ? t.rentDependsDice
        : money(currentRent)

  return (
    <div className="space-dialog__backdrop" onClick={onClose}>
      <BackToClose onClose={onClose} />
      <section
        className={`space-dialog${space.type === 'property' ? ` space--group-${space.group}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`space-dialog-title-${index}`}
        aria-describedby={`space-dialog-description-${index}`}
        tabIndex={-1}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
        onTouchStart={(event) => {
          touchStartY.current = event.touches[0]?.clientY ?? null
          touchStartX.current = event.touches[0]?.clientX ?? null
        }}
        onTouchEnd={(event) => {
          const startY = touchStartY.current
          const startX = touchStartX.current
          const end = event.changedTouches[0]
          touchStartY.current = null
          touchStartX.current = null
          if (startY === null || startX === null || !end) return
          if (shouldDismissDialogOnSwipe(startY, startX, end.clientY, end.clientX, event.currentTarget.scrollTop)) onClose()
          else {
            const step = getSwipeStep(startY, startX, end.clientY, end.clientX)
            if (step) onShow?.(step === 1 ? next : previous)
          }
        }}
      >
        <span className="space-dialog__grabber" aria-hidden="true" />
        <button className="space-dialog__close" type="button" onClick={onClose} aria-label={t.closeDetails}>×</button>
        {space.type === 'property' && <span className={`space-dialog__band space--group-${space.group}`} aria-hidden="true" />}
        <h2 id={`space-dialog-title-${index}`} lang={language}>{space.name}</h2>
        <p id={`space-dialog-description-${index}`} className="space-dialog__sr-only">{t.propertyDescription}</p>
        <dl className="space-dialog__facts">
          <div><dt>{t.purchasePrice}</dt><dd>{money(price)}</dd></div>
          <div><dt>{t.owner}</dt><dd>{owner ? owner.name : t.noOwner}</dd></div>
          <div><dt>{t.mortgageValue}</dt><dd>{money(mortgage)}</dd></div>
          <div><dt>{t.currentRent}</dt><dd>{currentRentLabel}</dd></div>
          {earned !== null && <div data-fact="earned"><dt>{t.rentEarned}</dt><dd>{money(earned)}</dd></div>}
          {space.type === 'property' && <div><dt>{t.houseCost}</dt><dd>{money(edition.pricing.mode === 'custom' ? edition.pricing.houseCosts[space.group] : HOUSE_COST_BY_GROUP[space.group])}</dd></div>}
          {visitors.length > 0 && (
            <div data-fact="reach">
              <dt>{reachTexts[language].title}</dt>
              <dd>
                {visitors.map(({ playerId, percent }) => {
                  const seat = game.players.findIndex((player) => player.id === playerId)
                  const text = interpolate(reachTexts[language].chance, { player: game.players[seat].name, percent })
                  return (
                    <span key={playerId} className="space-dialog__visitor" title={text}>
                      <Piece className="space-dialog__visitor-token" seat={seat} color={game.players[seat].color} aria-hidden="true" />
                      <span aria-hidden="true">{percent}%</span>
                      <span className="space-dialog__sr-only">{text}</span>
                    </span>
                  )
                })}
              </dd>
            </div>
          )}
        </dl>
        {onChangeGame && <PropertyActions game={game} index={index} language={language} onChange={onChangeGame} dialogRef={dialogRef} />}
        {onAskForProperty && canAskForProperty(game, index) && (
          <button type="button" className="space-dialog__trade" onClick={() => { onClose(); onAskForProperty(index) }}>
            <TabIcon name="trade" /> <span>{getDictionary(language).dialogs.proposeTrade}</span>
          </button>
        )}
        <h3 className="space-dialog__sr-only">{t.rentTable}</h3>
        <RentTable space={space} index={index} edition={edition} language={language} currentLevel={currentLevel} />
        {space.type === 'utility' && owner && !mortgaged && diceTotal === null && (
          <p className="space-dialog__hint">{t.utilityHint}</p>
        )}
        {space.type === 'railroad' && owner && !mortgaged && (
          <p className="space-dialog__hint">{t.railroadHint}</p>
        )}
        {space.type === 'property' && !game.buildings[index] && owner && (
          <p className="space-dialog__hint">{t.monopolyHint}</p>
        )}
        {onShow && (
          <nav className="space-dialog__neighbours" aria-label={t.neighbourProperties}>
            <button type="button" onClick={() => onShow(previous)} aria-label={`${t.previousProperty}: ${boardSpaces[previous].name}`}>
              <span aria-hidden="true">‹</span> <span className="space-dialog__neighbour-name">{boardSpaces[previous].name}</span>
            </button>
            <button type="button" onClick={() => onShow(next)} aria-label={`${t.nextProperty}: ${boardSpaces[next].name}`}>
              <span className="space-dialog__neighbour-name">{boardSpaces[next].name}</span> <span aria-hidden="true">›</span>
            </button>
          </nav>
        )}
      </section>
    </div>
  )
}

/** The widths of a name for the rules in phone.css that find its largest letters: --phone-1 for one line, and so on. */
const lineWidths = (name: string, widths: readonly number[]) => Object.fromEntries(widths.map((width, index) => [`--${name}-${index + 1}`, width]))

/** A word that may break keeps together: it moves to the next line before it breaks. */
const wordsOf = (text: string) => text.split(/( )/).map((word, index) => /[\u00ad-]/.test(word) ? <span key={index} className="space__word">{word}</span> : word)

export default function Space({ space, index, side, style, game, pot = game.parkingPot, tokens = [], activePlayerId, movingPlayerId, language = 'en', onChangeGame, onAskForProperty }: SpaceProps) {
  const t = getUi(language)
  const [dialogOpen, setDialogOpen] = useState(false)
  // A neighbour chosen inside the dialog; null shows this space.
  const [neighbourIndex, setNeighbourIndex] = useState<number | null>(null)
  const neighbour = neighbourIndex === null ? undefined : getEdition(game.editionId).spaces[neighbourIndex]?.space
  const closeDialog = () => { setDialogOpen(false); setNeighbourIndex(null) }
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!dialogOpen) return

    const dialog = dialogRef.current
    dialog?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (dialog) handleDialogKeyDown(event, dialog, document.activeElement, closeDialog)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      restoreDialogTriggerFocus(triggerRef.current)
    }
  }, [dialogOpen])
  const { art, note, notePrefix } = details(space, index, language, game, pot)
  const abbreviation = getEdition(game.editionId).spaces[index]?.abbreviation
  const phoneLabel = getPhoneSpaceLabel(space.name)
  const fullWidths = isShortened(space.name) ? getLineWidths(space.name) : null
  const group = space.type === 'property' ? space.group : undefined
  const ownerId = game.owners[index]
  const owner = game.players.find((player) => player.id === ownerId)
  const development = game.buildings[index]
  const mortgaged = game.mortgaged.includes(index)
  const purchasable = isPurchasable(space)
  const rootRef = useRef<HTMLDivElement>(null)
  useSpaceMotion(rootRef, ownerId, development)
  const classes = ['space', `space--${space.type}`, `space--${side}`, ...(space.type === 'corner' ? [`space--corner-${space.kind}`] : [])]
  if (group) classes.push(`space--group-${group}`)
  if (owner) classes.push('space--owned')
  if (ownsWholeColour(game, index)) classes.push('space--whole-colour')
  if (mortgaged) classes.push('space--mortgaged')
  if (activePlayerId !== undefined && tokens.some((player) => player.id === activePlayerId)) classes.push('space--active-player')

  return (
    <div
      ref={rootRef}
      className={classes.join(' ')}
      data-side={side}
      data-names={[abbreviation && 'short', fullWidths && 'full'].filter(Boolean).join(' ')}
      style={{ ...style, '--name-lines': phoneLabel.lines, ...lineWidths('phone', phoneLabel.whole), ...lineWidths('broken', phoneLabel.broken), ...(fullWidths ? lineWidths('full', fullWidths) : {}), ...(abbreviation ? lineWidths('short', getLineWidths(abbreviation)) : {}), ...(owner ? { '--owner-color': owner.color } : {}) } as CSSProperties}
      role="group"
      aria-label={interpolate(t.spaceLabel, { number: index + 1, name: space.name, owner: owner ? ', ' + interpolate(t.ownedBy, { owner: owner.name }) : '', building: development ? ', ' + buildingLabel(development, language) : '', mortgage: mortgaged ? ', ' + t.mortgaged : '' })}
    >
      {group && <span className="space__band" aria-hidden="true" />}
      {(owner || development || mortgaged) && (
        <span className="space__indicators">
          {owner && (() => {
            const ownerNumber = game.players.findIndex((player) => player.id === owner.id) + 1
            const ownerShape = ['●', '▲', '■', '◆', '★', '⬟'][(ownerNumber - 1) % 6]
            return <span className={`space__ownership space__ownership--shape-${(ownerNumber - 1) % 6}`} data-owner-number={ownerNumber} title={interpolate(t.ownedBy, { owner: owner.name })} role="img" aria-label={interpolate(t.ownerLabel, { owner: owner.name })}><span aria-hidden="true">{ownerShape}</span><span className="space__ownership-initials" aria-hidden="true">{getOwnerInitials(game.players).get(owner.id)}</span></span>
          })()}
          {development && <span className={development === 'hotel' ? 'space__buildings space__buildings--hotel' : 'space__buildings'} data-houses={development === 'hotel' ? undefined : development} aria-label={buildingLabel(development, language)} title={buildingLabel(development, language)}>{development === 'hotel' ? <BuildingIcon kind="hotel" /> : Array.from({ length: development }, (_, house) => <BuildingIcon key={house} kind="house" />)}</span>}
          {mortgaged && <span className="space__mortgage" title={t.mortgaged} aria-label={t.mortgaged}>M</span>}
        </span>
      )}
      {purchasable ? (
        <button ref={triggerRef} className="space__details-trigger" type="button" onClick={() => setDialogOpen(true)} aria-haspopup="dialog" aria-label={interpolate(t.showDetails, { name: space.name })}>
          <span className="space__content">
            <span className="space__name" lang={language}>
              <span className="space__name-full">{space.name}</span>
              <span className="space__name-abbreviation" aria-hidden="true">{abbreviation ?? space.name}</span>
              <span className="space__name-phone" aria-hidden="true">{wordsOf(phoneLabel.text)}</span>
            </span>
            {art && <span className="space__icon" aria-hidden="true"><SpaceArt name={art} /></span>}
            {note && <span className="space__note">{notePrefix && <span className="space__note-prefix">{notePrefix} </span>}{note}</span>}
          </span>
        </button>
      ) : (
        <span className="space__content">
          <span className="space__name" lang={language}>
            <span className="space__name-full">{space.name}</span>
            <span className="space__name-abbreviation" aria-hidden="true">{abbreviation ?? space.name}</span>
            <span className="space__name-phone" aria-hidden="true">{wordsOf(phoneLabel.text)}</span>
          </span>
          {art && <span className="space__icon" aria-hidden="true"><SpaceArt name={art} /></span>}
          {note && <span className="space__note">{notePrefix && <span className="space__note-prefix">{notePrefix} </span>}{note}</span>}
        </span>
      )}
      {tokens.length > 0 && (
        <span className="space__tokens" role="group" aria-label={tokens.map((player) => player.name).join(', ')}>
          {tokens.map((p) => {
            const playerNumber = game.players.findIndex((player) => player.id === p.id) + 1
            const accessibleName = interpolate(t.playerToken, { player: p.name, number: playerNumber })
              + (p.controller === 'computer' ? ', ' + t.computerPlayer : '')
              + (p.inJail ? ', ' + t.inJail : '')
            return (
              <span
                key={p.id}
                className={['token', `token--shape-${(playerNumber - 1) % 6}`, p.id === activePlayerId && 'is-active', p.id === movingPlayerId && 'token--moving', p.inJail && classes.includes('space--corner-jail') && 'is-jailed', 'piece'].filter(Boolean).join(' ')}
                style={{ '--player-color': p.color } as CSSProperties}
                title={p.inJail ? `${p.name} (${t.inJail})` : p.name}
                role="img"
                aria-label={accessibleName}
                data-player-number={playerNumber}
              >
                <span className="token__shape" aria-hidden="true"><TokenFigure index={playerNumber - 1} /></span>
                {p.controller === 'computer' && <ComputerMark />}
              </span>
            )
          })}
        </span>
      )}
      {dialogOpen && purchasable && (() => {
        const shown = neighbourIndex !== null && neighbour && isPurchasable(neighbour) ? { space: neighbour, index: neighbourIndex } : { space, index }
        const dialog = <PropertyDialog {...shown} game={game} onClose={closeDialog} onShow={setNeighbourIndex} dialogRef={dialogRef} language={language} onChangeGame={onChangeGame} onAskForProperty={onAskForProperty} />
        return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
      })()}
    </div>
  )
}
