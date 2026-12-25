import { useRef, useState, type ReactNode } from 'react'
import { GAME_FILE_LIMIT, readGameFile } from '../game/game-file'
import type { GameState } from '../game/state'
import { gameFileTexts } from '../i18n/gameFile'
import type { Language } from '../i18n/types'
import SavedGame from './SavedGame'

type OpenGameFileProps = {
  language: Language
  replaces: boolean
  onOpen: (game: GameState) => void
  /** Why the saved game cannot simply wait among the others. */
  problem?: ReactNode
  /** Shown below the button, and hidden while the game from a file waits for an answer. */
  children: ReactNode
}

/**
 * Picks a file with a game, shows what is in it and asks before it takes the place of the saved one.
 * Not a dialog of its own: one opened after the file is read closes together with the dialog below it on Escape and back.
 */
export default function OpenGameFile({ language, replaces, onOpen, problem: keepProblem, children }: OpenGameFileProps) {
  const [found, setFound] = useState<GameState | null>(null)
  const [problem, setProblem] = useState<'invalid' | 'incompatible' | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const returning = useRef(false)
  const t = gameFileTexts[language]
  const read = async (file: File) => {
    const text = file.size > GAME_FILE_LIMIT ? '' : await file.text().catch(() => '')
    const result = readGameFile(text)
    setFound(result.status === 'loaded' ? result.game : null)
    setProblem(result.status === 'loaded' ? null : result.status === 'invalid' ? 'invalid' : 'incompatible')
  }
  if (found) {
    return (
      <section className="game-file" aria-labelledby="game-file-title">
        <h3 id="game-file-title" tabIndex={-1} ref={(heading) => heading?.focus()}>{t.title}</h3>
        <SavedGame game={found} language={language} />
        <p>{t.question}{replaces && <> <strong>{t.replaces}</strong></>}</p>
        {keepProblem}
        <button type="button" className="setup__start" onClick={() => onOpen(found)}>{t.start}</button>
        <button type="button" onClick={() => { returning.current = true; setFound(null) }}>{t.cancel}</button>
      </section>
    )
  }
  return (
    <>
      <div className="open-game-file">
        <button type="button" ref={(button) => { if (button && returning.current) { returning.current = false; button.focus() } }} onClick={() => { setProblem(null); input.current?.click() }}>{t.open}</button>
        <input ref={input} type="file" accept=".txt,.json,text/plain,application/json" hidden onChange={(event) => {
          const file = event.target.files?.[0]
          // The same file can be picked again.
          event.target.value = ''
          if (file) void read(file)
        }} />
        {problem && <p role="alert">{t[problem]}</p>}
      </div>
      {children}
    </>
  )
}
