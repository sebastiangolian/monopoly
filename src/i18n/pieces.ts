import type { Language } from './types'

type PieceTexts = { title: string; button: string; taken: string; swap: string; names: readonly string[] }

/** The names follow the order of the figures in TokenFigure. */
export const pieceTexts: Record<Language, PieceTexts> = {
  en: { title: 'Choose a piece', button: 'Piece of player {number}: {piece}', taken: '{piece}, {player}', swap: 'If you take the piece of another player, you swap.', names: ['Car', 'Sailing boat', 'Rocket', 'Cat', 'Plane', 'Duck', 'Umbrella', 'Top hat'] },
  pl: { title: 'Wybierz pionek', button: 'Pionek gracza {number}: {piece}', taken: '{piece}, {player}', swap: 'Jeśli weźmiesz pionek innego gracza, zamienicie się.', names: ['Samochód', 'Żaglówka', 'Rakieta', 'Kot', 'Samolot', 'Kaczka', 'Parasol', 'Cylinder'] },
  es: { title: 'Elige una ficha', button: 'Ficha del jugador {number}: {piece}', taken: '{piece}, {player}', swap: 'Si eliges la ficha de otro jugador, las intercambiáis.', names: ['Coche', 'Velero', 'Cohete', 'Gato', 'Avión', 'Pato', 'Paraguas', 'Chistera'] },
}
