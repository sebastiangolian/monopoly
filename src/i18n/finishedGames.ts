import type { Language } from './types'

type Texts = { open: string; title: string; wins: string; round: string; clear: string; confirmClear: string }

export const finishedGamesTexts: Record<Language, Texts> = {
  en: { open: 'Games ({count})', title: 'Finished games', wins: 'Wins', round: 'Rounds: {count}', clear: 'Clear the list', confirmClear: 'Tap again to clear the list' },
  pl: { open: 'Partie ({count})', title: 'Rozegrane partie', wins: 'Wygrane', round: 'Rundy: {count}', clear: 'Wyczyść listę', confirmClear: 'Dotknij jeszcze raz, aby wyczyścić' },
  es: { open: 'Partidas ({count})', title: 'Partidas terminadas', wins: 'Victorias', round: 'Rondas: {count}', clear: 'Borrar la lista', confirmClear: 'Toca otra vez para borrar la lista' },
}
