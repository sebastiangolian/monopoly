import { useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { MIN_PLAYERS, PLAYER_COLORS } from '../game/rules'
import { getDictionary } from '../i18n'
import { playerOrderTexts } from '../i18n/playerOrder'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'
import TokenFigure from './TokenFigure'

type PlayerOrderProps = {
  /** The players at the table, in their order. */
  names: readonly string[]
  pieces: readonly number[]
  language: Language
  onSwap: (seat: number, other: number) => void
  onRemove: (seat: number) => void
}

// One function for every render: a new one would open the dialog again while it closes.
const openOnMount = (dialog: HTMLDialogElement | null) => { dialog?.showModal() }

const Arrow = ({ down = false }: { down?: boolean }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={down ? 'M12 5v14m-6-6 6 6 6-6' : 'M12 19V5m-6 6 6-6 6 6'} /></svg>

/** The players as they sit around the table: each can move up or down, and anybody can leave. */
export default function PlayerOrder({ names, pieces, language, onSwap, onRemove }: PlayerOrderProps) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const t = playerOrderTexts[language]
  // The focus goes along with the player, so that several steps are several presses of one key.
  const focus = (seat: number, action: string) => requestAnimationFrame(() => {
    const row = list.current?.children[Math.min(seat, list.current.children.length - 1)]
    const target = row?.querySelector<HTMLButtonElement>(`[data-action="${action}"]:not(:disabled)`) ?? row?.querySelector<HTMLButtonElement>('button:not(:disabled)')
    target?.focus()
  })
  const move = (seat: number, other: number, action: string) => {
    onSwap(seat, other)
    setMessage(interpolate(t.place, { player: names[seat], place: other + 1 }))
    focus(other, action)
  }
  return (
    <>
      <button ref={button} type="button" className="setup__player-order" aria-haspopup="dialog" onClick={() => { setMessage(''); setOpen(true) }}>{t.open}</button>
      {open && createPortal(
        <dialog ref={openOnMount} className="how-to-play player-order" aria-labelledby="player-order-title"
          onClose={() => { setOpen(false); button.current?.focus() }}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
          <header className="how-to-play__header">
            <h2 id="player-order-title">{t.title}</h2>
            <button type="button" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{getDictionary(language).common.close}</button>
          </header>
          <p>{t.hint}</p>
          <ol ref={list} className="player-order__list">
            {names.map((name, seat) => (
              <li key={seat} style={{ '--player-color': PLAYER_COLORS[seat] } as CSSProperties}>
                <span className="setup__player-token" data-player-number={seat + 1} aria-hidden="true"><TokenFigure figure={pieces[seat]} /></span>
                <span className="player-order__name">{name}</span>
                <button type="button" data-action="earlier" aria-label={interpolate(t.earlier, { player: name })} disabled={seat === 0} onClick={() => move(seat, seat - 1, 'earlier')}><Arrow /></button>
                <button type="button" data-action="later" aria-label={interpolate(t.later, { player: name })} disabled={seat === names.length - 1} onClick={() => move(seat, seat + 1, 'later')}><Arrow down /></button>
                <button type="button" data-action="remove" aria-label={interpolate(t.remove, { player: name })} disabled={names.length <= MIN_PLAYERS} onClick={() => {
                  onRemove(seat)
                  setMessage(interpolate(t.removed, { player: name }))
                  focus(seat, 'remove')
                }}><span aria-hidden="true">✕</span></button>
              </li>
            ))}
          </ol>
          <p role="status">{message}{names.length <= MIN_PLAYERS && ` ${t.fewest}`}</p>
        </dialog>,
        document.body,
      )}
    </>
  )
}
