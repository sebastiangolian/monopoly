import type { Language } from './types'

type Texts = {
  share: string
  /** Goes before the link in the message. */
  message: string
  copied: string
  failed: string
  title: string
  from: string
  names: string
  replaces: string
  later: string
  take: string
  leave: string
  damagedTitle: string
  damaged: string
}

export const sharedBoardTexts: Record<Language, Texts> = {
  en: {
    share: 'Send the board', message: '{game} on my own board: {board}', copied: 'The link is copied. Paste it into a message.', failed: 'The link could not be copied.',
    title: 'A board for you: {board}', from: 'Money and cards as in the edition {edition}.', names: 'New names: {names}.',
    replaces: 'It takes the place of your own board {board}.', later: 'You will find it on the new game screen.', take: 'Take this board', leave: 'No, thank you',
    damagedTitle: 'The board cannot be opened', damaged: 'A part of the link is missing. Ask for the board once more.',
  },
  pl: {
    share: 'Wyślij planszę', message: '{game} na mojej własnej planszy: {board}', copied: 'Link skopiowany. Wklej go do wiadomości.', failed: 'Nie udało się skopiować linku.',
    title: 'Plansza dla ciebie: {board}', from: 'Pieniądze i karty jak w edycji {edition}.', names: 'Nowe nazwy: {names}.',
    replaces: 'Zastąpi twoją własną planszę {board}.', later: 'Znajdziesz ją na ekranie nowej gry.', take: 'Weź tę planszę', leave: 'Nie, dziękuję',
    damagedTitle: 'Nie da się otworzyć planszy', damaged: 'Brakuje części linku. Poproś o planszę jeszcze raz.',
  },
  es: {
    share: 'Enviar el tablero', message: '{game} en mi propio tablero: {board}', copied: 'Enlace copiado. Pégalo en un mensaje.', failed: 'No se pudo copiar el enlace.',
    title: 'Un tablero para ti: {board}', from: 'Dinero y tarjetas como en la edición {edition}.', names: 'Nombres nuevos: {names}.',
    replaces: 'Ocupará el lugar de tu propio tablero {board}.', later: 'Lo encontrarás en la pantalla de partida nueva.', take: 'Quedarme el tablero', leave: 'No, gracias',
    damagedTitle: 'No se puede abrir el tablero', damaged: 'Falta una parte del enlace. Pide el tablero otra vez.',
  },
}
