import { useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { PIECE_COUNT } from '../game/pieces'
import { PLAYER_COLORS } from '../game/rules'
import { getDictionary } from '../i18n'
import { pieceTexts } from '../i18n/pieces'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'
import TokenFigure from './TokenFigure'

type PieceChoiceProps = {
  seat: number
  /** Names of the players at the table and the piece of every seat. */
  names: readonly string[]
  pieces: readonly number[]
  language: Language
  onChoose: (piece: number) => void
}

// One function for every render: a new one would open the dialog again while it closes.
const openOnMount = (dialog: HTMLDialogElement | null) => { dialog?.showModal() }

/** The piece of a player on the new game screen; a tap shows all of them. */
export default function PieceChoice({ seat, names, pieces, language, onChoose }: PieceChoiceProps) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const t = pieceTexts[language]
  const others = names.map((_, other) => other).filter((other) => other !== seat)
  return (
    <>
      <button ref={button} type="button" className="setup__piece" aria-haspopup="dialog" aria-label={interpolate(t.button, { number: seat + 1, piece: t.names[pieces[seat]] })} onClick={() => setOpen(true)}>
        <span className="setup__player-token" data-player-number={seat + 1} aria-hidden="true"><TokenFigure index={seat} /></span>
      </button>
      {open && createPortal(
        <dialog ref={openOnMount} className="how-to-play piece-choice" aria-labelledby="piece-choice-title"
          onClose={() => { setOpen(false); button.current?.focus() }}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
          <header className="how-to-play__header">
            <h2 id="piece-choice-title">{t.title}</h2>
            <button type="button" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{getDictionary(language).common.close}</button>
          </header>
          <div className="piece-choice__list">
            {Array.from({ length: PIECE_COUNT }, (_, piece) => {
              const owner = others.find((other) => pieces[other] === piece)
              const color = owner ?? seat
              return (
                <button key={piece} type="button" aria-pressed={pieces[seat] === piece} style={{ '--player-color': PLAYER_COLORS[color] } as CSSProperties}
                  aria-label={owner === undefined ? t.names[piece] : interpolate(t.taken, { piece: t.names[piece], player: names[owner] })}
                  onClick={(event) => { onChoose(piece); event.currentTarget.closest('dialog')?.close() }}>
                  <span className="setup__player-token" data-player-number={color + 1} aria-hidden="true"><TokenFigure figure={piece} /></span>
                  <span>{t.names[piece]}</span>
                </button>
              )
            })}
          </div>
          <p>{t.swap}</p>
        </dialog>,
        document.body,
      )}
    </>
  )
}
