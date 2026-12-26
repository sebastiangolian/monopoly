import type { Language } from './types'

type Texts = { open: string; title: string; finished: string; none: string; wins: string; record: string; round: string; story: string; clear: string; confirmClear: string }

export const finishedGamesTexts: Record<Language, Texts> = {
  en: { open: 'Games ({count})', title: 'Games', finished: 'Finished games', none: 'The games finished on this device will be listed here.', wins: 'Wins', record: '{wins} of {games}', round: 'Rounds: {count}', story: 'How it went', clear: 'Clear the list', confirmClear: 'Tap again to clear the list' },
  pl: { open: 'Partie ({count})', title: 'Partie', finished: 'Rozegrane partie', none: 'Tu znajdą się partie rozegrane na tym urządzeniu.', wins: 'Wygrane', record: '{wins} z {games}', round: 'Rundy: {count}', story: 'Przebieg partii', clear: 'Wyczyść listę', confirmClear: 'Dotknij jeszcze raz, aby wyczyścić' },
  es: { open: 'Partidas ({count})', title: 'Partidas', finished: 'Partidas terminadas', none: 'Aquí aparecerán las partidas terminadas en este dispositivo.', wins: 'Victorias', record: '{wins} de {games}', round: 'Rondas: {count}', story: 'Cómo fue la partida', clear: 'Borrar la lista', confirmClear: 'Toca otra vez para borrar la lista' },
}
