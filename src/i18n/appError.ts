import type { Language } from './types'

type AppErrorTexts = {
  title: string
  kept: string
  details: string
  unknown: string
  restore: string
  startNew: string
  unavailable: string
  noSave: string
  notRemoved: string
}

/** On its own, so the screen that reports a failure depends on as little of the app as possible. */
export const appError: Record<Language, AppErrorTexts> = {
  en: {
    title: 'The game could not continue',
    kept: 'An unexpected error interrupted the game. Your last saved game has been kept.',
    details: 'Error details',
    unknown: 'An unknown application error occurred.',
    restore: 'Restore last saved game',
    startNew: 'Start a new game',
    unavailable: 'Saved games are unavailable in this browser.',
    noSave: 'No valid saved game could be found. Start a new game instead.',
    notRemoved: 'The previous save could not be removed. Check browser storage permissions and try again.',
  },
  pl: {
    title: 'Gra nie mogła działać dalej',
    kept: 'Grę przerwał nieoczekiwany błąd. Ostatni zapis gry został zachowany.',
    details: 'Szczegóły błędu',
    unknown: 'Wystąpił nieznany błąd aplikacji.',
    restore: 'Przywróć ostatni zapis',
    startNew: 'Rozpocznij nową grę',
    unavailable: 'Zapisy gier są niedostępne w tej przeglądarce.',
    noSave: 'Nie znaleziono poprawnego zapisu. Rozpocznij nową grę.',
    notRemoved: 'Nie udało się usunąć poprzedniego zapisu. Sprawdź uprawnienia przeglądarki do pamięci i spróbuj ponownie.',
  },
  es: {
    title: 'El juego no pudo continuar',
    kept: 'Un error inesperado interrumpió la partida. Se ha conservado la última partida guardada.',
    details: 'Detalles del error',
    unknown: 'Se produjo un error desconocido en la aplicación.',
    restore: 'Restaurar la última partida',
    startNew: 'Iniciar una nueva partida',
    unavailable: 'Las partidas guardadas no están disponibles en este navegador.',
    noSave: 'No se encontró ninguna partida válida. Inicia una nueva partida.',
    notRemoved: 'No se pudo eliminar la partida anterior. Revisa los permisos de almacenamiento del navegador e inténtalo de nuevo.',
  },
}
