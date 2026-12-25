import type { Language } from './types'

export const undoTexts: Record<Language, { undo: string; log: string }> = {
  en: { undo: 'Undo the last move', log: '{player} takes back the last move.' },
  pl: { undo: 'Cofnij ostatni ruch', log: '{player} cofa ostatni ruch.' },
  es: { undo: 'Deshacer la última jugada', log: '{player} deshace la última jugada.' },
}
