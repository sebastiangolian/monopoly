import type { RefObject } from 'react'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getPropertyMoves, type ChangeGame } from './propertyMoves'
import { useSteadyTap } from './useSteadyTap'

/** The buttons of a property's details, so that nobody has to look for it again in the Properties tab. */
export default function PropertyActions({ game, index, language, onChange, dialogRef }: {
  game: GameState
  index: number
  language: Language
  onChange: ChangeGame
  dialogRef: RefObject<HTMLElement | null>
}) {
  const isSteady = useSteadyTap()
  const moves = getPropertyMoves(game, index, language)
  if (moves.length === 0) return null
  return (
    <div className="space-dialog__actions">
      {moves.map(({ key, label, change }) => (
        <button key={key} type="button" data-action={key} onClick={() => {
          if (!isSteady(key)) return
          onChange(change)
          // The last house takes its button away; the keyboard stays in the dialog.
          requestAnimationFrame(() => {
            if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus()
          })
        }}>{label}</button>
      ))}
    </div>
  )
}
