import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { mortgageValue } from '../board/spaces'
import type { BoardSpace } from '../board/types'
import type { GameState, Player, PropertyDevelopment } from '../game/state'
import { HOUSE_COST_BY_GROUP, PROPERTY_RENT, RAILROAD_RENT, UTILITY_MULTIPLIERS } from '../game/rents'
import { calculateRent } from '../game/rules'

export type BoardSide = 'bottom' | 'left' | 'top' | 'right' | 'corner'

type PurchasableSpace = Extract<BoardSpace, { type: 'property' | 'railroad' | 'utility' }>

type SpaceProps = {
  space: BoardSpace
  index: number
  side: BoardSide
  style: CSSProperties
  game: GameState
  tokens?: readonly Player[]
  activePlayerId?: number
  movingPlayerId?: number | null
}

const CORNER_ICONS = { go: '➡️', jail: '🔒', freeParking: '🅿️', goToJail: '👮' } as const

function details(space: BoardSpace): { icon?: string; note?: string } {
  switch (space.type) {
    case 'corner': return { icon: CORNER_ICONS[space.kind] }
    case 'property': return { note: `$${space.price}` }
    case 'railroad': return { icon: '🚂', note: `$${space.price}` }
    case 'utility': return { icon: space.icon, note: `$${space.price}` }
    case 'tax': return { icon: '💰', note: `Pay $${space.amount}` }
    case 'card': return { icon: space.deck === 'chance' ? '❓' : '📦' }
  }
}

function buildingLabel(development: PropertyDevelopment): string {
  return development === 'hotel' ? 'Hotel' : `${development} ${development === 1 ? 'house' : 'houses'}`
}

function isPurchasable(space: BoardSpace): space is PurchasableSpace {
  return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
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

function RentTable({ space }: { space: PurchasableSpace }) {
  if (space.type === 'property') {
    const rents = PROPERTY_RENT[space.name]
    return rents ? (
      <table className="space-dialog__rent-table">
        <thead><tr><th>Poziom</th><th>Czynsz</th></tr></thead>
        <tbody>
          {['Bez zabudowy', '1 dom', '2 domy', '3 domy', '4 domy', 'Hotel'].map((level, index) => (
            <tr key={level}><td>{level}</td><td>${rents[index]}</td></tr>
          ))}
        </tbody>
      </table>
    ) : <p>Brak tabeli czynszów dla tej ulicy.</p>
  }
  if (space.type === 'railroad') {
    return (
      <table className="space-dialog__rent-table">
        <thead><tr><th>Liczba dworców</th><th>Czynsz</th></tr></thead>
        <tbody>{RAILROAD_RENT.map((rent, index) => (
          <tr key={rent}><td>{index + 1}</td><td>${rent}</td></tr>
        ))}</tbody>
      </table>
    )
  }
  return (
    <table className="space-dialog__rent-table">
      <thead><tr><th>Liczba przedsiębiorstw</th><th>Mnożnik rzutu</th></tr></thead>
      <tbody>{UTILITY_MULTIPLIERS.map((multiplier, index) => (
        <tr key={multiplier}><td>{index + 1}</td><td>×{multiplier}</td></tr>
      ))}</tbody>
    </table>
  )
}

export function PropertyDialog({ space, index, game, onClose, dialogRef }: {
  space: PurchasableSpace
  index: number
  game: GameState
  onClose: () => void
  dialogRef: RefObject<HTMLElement | null>
}) {
  const ownerId = game.owners[index]
  const owner = game.players.find((player) => player.id === ownerId)
  const mortgaged = game.mortgaged.includes(index)
  const diceTotal = game.dice ? game.dice[0] + game.dice[1] : null
  const currentRent = calculateRent(index, game.owners, diceTotal ?? 0, game.mortgaged, game.buildings)
  const mortgage = mortgageValue(space)
  const currentRentLabel = ownerId === undefined
    ? '$0 (brak właściciela)'
    : mortgaged
      ? '$0 (hipoteka)'
      : space.type === 'utility' && diceTotal === null
        ? 'Zależny od rzutu kośćmi'
        : `$${currentRent}`

  return (
    <div className="space-dialog__backdrop" onClick={onClose}>
      <section
        className="space-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`space-dialog-title-${index}`}
        aria-describedby={`space-dialog-description-${index}`}
        tabIndex={-1}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
      >
        <button className="space-dialog__close" type="button" onClick={onClose} aria-label="Zamknij szczegóły">×</button>
        <h2 id={`space-dialog-title-${index}`}>{space.name}</h2>
        <p id={`space-dialog-description-${index}`} className="space-dialog__sr-only">Szczegóły nieruchomości, jej czynszu, właściciela i hipoteki.</p>
        <dl className="space-dialog__facts">
          <div><dt>Cena zakupu</dt><dd>${space.price}</dd></div>
          <div><dt>Właściciel</dt><dd>{owner ? owner.name : 'Brak (pole dostępne)'}</dd></div>
          <div><dt>Wartość hipoteki</dt><dd>${mortgage}</dd></div>
          <div><dt>Status</dt><dd>{mortgaged ? 'Zastawiona (hipoteka)' : 'Bez hipoteki'}</dd></div>
          <div><dt>Aktualny czynsz</dt><dd>{currentRentLabel}</dd></div>
          {space.type === 'property' && <div><dt>Koszt budowy domu</dt><dd>${HOUSE_COST_BY_GROUP[space.group]}</dd></div>}
        </dl>
        <h3>Tabela czynszów</h3>
        <RentTable space={space} />
        {space.type === 'utility' && owner && !mortgaged && diceTotal === null && (
          <p className="space-dialog__hint">Czynsz jest obliczany po rzucie kośćmi; mnożnik zależy od liczby przedsiębiorstw należących do właściciela.</p>
        )}
        {space.type === 'railroad' && owner && !mortgaged && (
          <p className="space-dialog__hint">Czynsz zależy od liczby dworców należących do właściciela.</p>
        )}
        {space.type === 'property' && !game.buildings[index] && owner && (
          <p className="space-dialog__hint">Właściciel kompletnej grupy kolorystycznej pobiera podwójny czynsz za ulicę bez zabudowy.</p>
        )}
      </section>
    </div>
  )
}

export default function Space({ space, index, side, style, game, tokens = [], activePlayerId, movingPlayerId }: SpaceProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!dialogOpen) return

    const dialog = dialogRef.current
    dialog?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (dialog) handleDialogKeyDown(event, dialog, document.activeElement, () => setDialogOpen(false))
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      restoreDialogTriggerFocus(triggerRef.current)
    }
  }, [dialogOpen])
  const { icon, note } = details(space)
  const group = space.type === 'property' ? space.group : undefined
  const ownerId = game.owners[index]
  const owner = game.players.find((player) => player.id === ownerId)
  const development = game.buildings[index]
  const mortgaged = game.mortgaged.includes(index)
  const purchasable = isPurchasable(space)
  const classes = ['space', `space--${space.type}`, `space--${side}`]
  if (group) classes.push(`space--group-${group}`)
  if (owner) classes.push('space--owned')
  if (mortgaged) classes.push('space--mortgaged')

  return (
    <div
      className={classes.join(' ')}
      style={{ ...style, ...(owner ? { '--owner-color': owner.color } as CSSProperties : {}) }}
      role="group"
      aria-label={`Space ${index + 1} of 40: ${space.name}${owner ? `, owned by ${owner.name}` : ''}${development ? `, ${buildingLabel(development)}` : ''}${mortgaged ? ', mortgaged' : ''}`}
    >
      {group && <span className="space__band" aria-hidden="true" />}
      {purchasable && owner && (
        <span className="space__ownership" title={`Owned by ${owner.name}`} aria-label={`Owner: ${owner.name}`}>{owner.name.slice(0, 1).toUpperCase()}</span>
      )}
      {development && (
        <span className={development === 'hotel' ? 'space__buildings space__buildings--hotel' : 'space__buildings'} aria-label={buildingLabel(development)} title={buildingLabel(development)}>
          {development === 'hotel' ? '★' : '■'.repeat(development)}
        </span>
      )}
      {mortgaged && <span className="space__mortgage" title="Mortgaged" aria-label="Mortgaged">M</span>}
      {purchasable ? (
        <button ref={triggerRef} className="space__details-trigger" type="button" onClick={() => setDialogOpen(true)} aria-haspopup="dialog" aria-label={`Pokaż szczegóły: ${space.name}`}>
          <span className="space__name">{space.name}</span>
          {icon && <span className="space__icon" aria-hidden="true">{icon}</span>}
          {note && <span className="space__note">{note}</span>}
        </button>
      ) : (
        <>
          <span className="space__name">{space.name}</span>
          {icon && <span className="space__icon" aria-hidden="true">{icon}</span>}
          {note && <span className="space__note">{note}</span>}
        </>
      )}
      {tokens.length > 0 && (
        <span className="space__tokens">
          {tokens.map((p) => (
            <span
              key={p.id}
              className={['token', p.id === activePlayerId && 'is-active', p.id === movingPlayerId && 'token--moving'].filter(Boolean).join(' ')}
              style={{ background: p.color }}
              title={p.inJail ? `${p.name} (in Jail)` : p.name}
              role="img"
              aria-label={`${p.name}'s token, player ${game.players.findIndex((player) => player.id === p.id) + 1}${p.inJail ? ', in Jail' : ''}`}
            >{game.players.findIndex((player) => player.id === p.id) + 1}</span>
          ))}
        </span>
      )}
      {dialogOpen && purchasable && <PropertyDialog space={space} index={index} game={game} onClose={() => setDialogOpen(false)} dialogRef={dialogRef} />}
    </div>
  )
}
