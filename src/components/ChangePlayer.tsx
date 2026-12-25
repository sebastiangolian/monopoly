import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isLastPerson, isNameTaken, PLAYER_NAME_LENGTH, type PlayerChange } from '../game/change-player'
import type { ComputerDifficulty, GameState, Player, PlayerController } from '../game/state'
import { getDictionary } from '../i18n'
import { changePlayerTexts } from '../i18n/changePlayer'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'

type Props = {
  game: GameState
  player: Player
  language: Language
  onChange: (change: PlayerChange) => void
  /** The computers wait while the form is open. */
  onOpenChange?: (open: boolean) => void
}

/** A button beside a player that opens the form for their name and for who plays: a person or a computer. */
export default function ChangePlayer({ game, player, language, onChange, onOpenChange }: Props) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const notify = useRef(onOpenChange)
  notify.current = onOpenChange
  useEffect(() => {
    if (!open) return
    notify.current?.(true)
    return () => notify.current?.(false)
  }, [open])
  const t = changePlayerTexts[language]
  return (
    <>
      <button ref={button} type="button" className="change-player__open" aria-haspopup="dialog" aria-label={interpolate(t.openFor, { player: player.name })} onClick={() => setOpen(true)}>{t.open}</button>
      {open && createPortal(<ChangePlayerForm game={game} player={player} language={language} onChange={onChange} onClose={() => { setOpen(false); button.current?.focus() }} />, document.body)}
    </>
  )
}

function ChangePlayerForm({ game, player, language, onChange, onClose }: Omit<Props, 'onOpenChange'> & { onClose: () => void }) {
  const [name, setName] = useState(player.name)
  const [controller, setController] = useState<PlayerController>(player.controller)
  const [difficulty, setDifficulty] = useState<ComputerDifficulty>(player.difficulty === 'easy' || player.difficulty === 'hard' ? player.difficulty : 'normal')
  const [taken, setTaken] = useState(false)
  const nameField = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const t = changePlayerTexts[language]
  const ui = getUi(language)
  const last = isLastPerson(game, player.id)
  return (
    <dialog ref={dialog} className="how-to-play own-board change-player" aria-labelledby="change-player-title" onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault()
        if (isNameTaken(game, player.id, name)) {
          setTaken(true)
          nameField.current?.focus()
          return
        }
        onChange({ name, controller, difficulty })
        dialog.current?.close()
      }}>
        <header className="how-to-play__header">
          <h2 id="change-player-title">{t.title}</h2>
          <button type="button" onClick={() => dialog.current?.close()}>{getDictionary(language).common.close}</button>
        </header>
        <div className="own-board__fields">
          <p>{t.intro}</p>
          <label className="own-board__name">
            <span>{t.name}</span>
            <input ref={nameField} type="text" aria-invalid={taken || undefined} aria-describedby={taken ? 'change-player-taken' : undefined} value={name} placeholder={player.name} maxLength={PLAYER_NAME_LENGTH} autoComplete="off" enterKeyHint="done" onChange={(event) => { setName(event.target.value); setTaken(false) }} />
          </label>
          {taken && <p id="change-player-taken" className="own-board__wrong" role="alert">{t.nameTaken}</p>}
          <fieldset aria-describedby={last ? 'change-player-last' : undefined}>
            <legend>{t.who}</legend>
            <div className="setup__segmented">
              {(['human', 'computer'] as const).map((option) => (
                <label key={option}>
                  <input type="radio" name="change-player-controller" value={option} checked={controller === option} disabled={option === 'computer' && last} onChange={() => setController(option)} />
                  <span>{option === 'human' ? ui.humanPlayer : ui.computerPlayer}</span>
                </label>
              ))}
            </div>
            {last && <p id="change-player-last">{t.lastPerson}</p>}
          </fieldset>
          {controller === 'computer' && (
            <label className="own-board__name">
              <span>{ui.computerDifficulty}</span>
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as ComputerDifficulty)}>
                <option value="easy">{ui.difficultyEasy}</option>
                <option value="normal">{ui.difficultyNormal}</option>
                <option value="hard">{ui.difficultyHard}</option>
              </select>
            </label>
          )}
        </div>
        <footer className="own-board__footer"><button type="submit">{t.save}</button></footer>
      </form>
    </dialog>
  )
}
