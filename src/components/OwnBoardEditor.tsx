import { useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { EDITIONS } from '../editions'
import { findRepeatedNames, NAMED_SPACES, OWN_NAME_LENGTH, toOwnEditionId, type OwnBoard } from '../editions/own'
import { emptyOwnBoard, persistOwnBoardDraft, readOwnBoardDraft } from '../game/own-board'
import { getDictionary } from '../i18n'
import { ownBoardTexts } from '../i18n/ownBoard'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'

/** The named spaces by colour, then railroads and utilities; every entry is a place in `OwnBoard.names`. */
const GROUPS = [...Object.keys(EDITIONS.usa.colourGroups), 'railroad', 'utility'].map((key) => [key, NAMED_SPACES.flatMap((index, place) => {
  const { space } = EDITIONS.usa.spaces[index]
  return (space.type === 'property' ? space.group : space.type) === key ? [place] : []
})] as const)

/** The form for a board with the player's own names. What is typed is kept at once, so closing it loses nothing. */
export default function OwnBoardEditor({ language, base, onSave, onClose }: { language: Language; base: string; onSave: (editionId: string) => void; onClose: () => void }) {
  const t = ownBoardTexts[language]
  const ui = getUi(language)
  const [board, setBoard] = useState<OwnBoard>(() => readOwnBoardDraft() ?? emptyOwnBoard(base))
  const change = (next: OwnBoard) => { setBoard(next); persistOwnBoardDraft(next) }
  const printed = EDITIONS[board.base]
  const repeated = findRepeatedNames(board, printed)
  const title = (key: string) => key === 'railroad' ? t.railroads : key === 'utility' ? t.utilities : ui.colourGroups[key as keyof typeof ui.colourGroups]
  // The keyboard of a phone has one key for "next": with 28 names it must not save and close.
  const goToNext = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    const fields = [...event.currentTarget.form!.querySelectorAll<HTMLInputElement>('input[type="text"]')]
    const next = fields[fields.indexOf(event.currentTarget) + 1]
    if (next) next.focus()
    else event.currentTarget.form!.querySelector<HTMLElement>('[type="submit"]')?.focus()
  }
  return createPortal(
    <dialog ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal() }} className="how-to-play own-board" aria-labelledby="own-board-title" onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault()
        // For React this form is inside the one of the new game, which would start.
        event.stopPropagation()
        if (repeated.length > 0) {
          event.currentTarget.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
          return
        }
        onSave(toOwnEditionId({ ...board, name: board.name.trim() || t.defaultName }, printed))
        event.currentTarget.closest('dialog')?.close()
      }}>
        <header className="how-to-play__header">
          <h2 id="own-board-title">{t.title}</h2>
          <button type="button" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{getDictionary(language).common.close}</button>
        </header>
        <div className="own-board__fields">
          <p>{t.intro}</p>
          <label className="own-board__name">
            <span>{t.boardName}</span>
            <input type="text" value={board.name} placeholder={t.defaultName} maxLength={OWN_NAME_LENGTH} autoComplete="off" enterKeyHint="next" onKeyDown={goToNext} onChange={(event) => change({ ...board, name: event.target.value })} />
          </label>
          <fieldset className="own-board__base">
            <legend>{t.base}</legend>
            <div className="setup__segmented">
              {Object.values(EDITIONS).map((edition) => (
                <label key={edition.id}>
                  <input type="radio" name="own-board-base" value={edition.id} checked={board.base === edition.id} onChange={() => change({ ...board, base: edition.id })} />
                  <span>{edition.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {GROUPS.map(([key, places]) => (
            <fieldset key={key} className={`own-board__group space--group-${key}`}>
              <legend>{title(key)}</legend>
              {places.map((place) => {
                const { name } = printed.spaces[NAMED_SPACES[place]].space
                const wrong = repeated.includes(place)
                return (
                  <div key={place}>
                    <input type="text" value={board.names[place]} placeholder={name} aria-label={interpolate(t.field, { space: name })} maxLength={OWN_NAME_LENGTH} autoComplete="off" autoCapitalize="words" enterKeyHint="next"
                      aria-invalid={wrong || undefined} aria-describedby={wrong ? `own-board-wrong-${place}` : undefined} onKeyDown={goToNext}
                      onChange={(event) => change({ ...board, names: board.names.map((current, index) => index === place ? event.target.value : current) })} />
                    {wrong && <p id={`own-board-wrong-${place}`} className="own-board__wrong">{t.repeated}</p>}
                  </div>
                )
              })}
            </fieldset>
          ))}
        </div>
        <footer className="own-board__footer"><button type="submit">{t.save}</button></footer>
      </form>
    </dialog>,
    document.body,
  )
}
