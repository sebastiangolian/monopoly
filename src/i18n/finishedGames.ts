import type { Language } from './types'

type Texts = { open: string; title: string; finished: string; none: string; wins: string; round: string; clear: string; confirmClear: string }

export const finishedGamesTexts: Record<Language, Texts> = {
  en: { open: 'Games ({count})', title: 'Games', finished: 'Finished games', none: 'The games finished on this device will be listed here.', wins: 'Wins', round: 'Rounds: {count}', clear: 'Clear the list', confirmClear: 'Tap again to clear the list' },
  pl: { open: 'Partie ({count})', title: 'Partie', finished: 'Rozegrane partie', none: 'Tu znajdą się partie rozegrane na tym urządzeniu.', wins: 'Wygrane', round: 'Rundy: {count}', clear: 'Wyczyść listę', confirmClear: 'Dotknij jeszcze raz, aby wyczyścić' },
  es: { open: 'Partidas ({count})', title: 'Partidas', finished: 'Partidas terminadas', none: 'Aquí aparecerán las partidas terminadas en este dispositivo.', wins: 'Victorias', round: 'Rondas: {count}', clear: 'Borrar la lista', confirmClear: 'Toca otra vez para borrar la lista' },
}
