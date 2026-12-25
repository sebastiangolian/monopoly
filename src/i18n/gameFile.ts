import type { Language } from './types'

type Texts = {
  save: string; saveHint: string; saveFailed: string
  open: string; title: string; question: string; replaces: string; start: string; cancel: string
  invalid: string; incompatible: string
}

export const gameFileTexts: Record<Language, Texts> = {
  en: {
    save: 'Save the game to a file', saveHint: 'To play on another device, open the file there: New game, Games.', saveFailed: 'The file could not be saved.',
    open: 'Open a game from a file', title: 'Game from a file', question: 'Play on from this moment?', replaces: 'It replaces the game saved on this device.', start: 'Play this game', cancel: 'Cancel',
    invalid: 'This file does not hold a game that can be opened.', incompatible: 'This game comes from another version. Update the game and try again.',
  },
  pl: {
    save: 'Zapisz grę do pliku', saveHint: 'Aby grać dalej na innym urządzeniu, otwórz tam plik: Nowa gra, Partie.', saveFailed: 'Nie udało się zapisać pliku.',
    open: 'Otwórz grę z pliku', title: 'Gra z pliku', question: 'Grać dalej od tego miejsca?', replaces: 'Zastąpi grę zapisaną na tym urządzeniu.', start: 'Zagraj w tę grę', cancel: 'Anuluj',
    invalid: 'W tym pliku nie ma gry, którą da się otworzyć.', incompatible: 'Ta gra pochodzi z innej wersji. Zaktualizuj grę i spróbuj ponownie.',
  },
  es: {
    save: 'Guardar la partida en un archivo', saveHint: 'Para seguir en otro dispositivo, abre allí el archivo: Nueva partida, Partidas.', saveFailed: 'No se pudo guardar el archivo.',
    open: 'Abrir una partida de un archivo', title: 'Partida de un archivo', question: '¿Seguir jugando desde este momento?', replaces: 'Sustituye la partida guardada en este dispositivo.', start: 'Jugar esta partida', cancel: 'Cancelar',
    invalid: 'Este archivo no contiene una partida que se pueda abrir.', incompatible: 'Esta partida es de otra versión. Actualiza el juego e inténtalo de nuevo.',
  },
}
