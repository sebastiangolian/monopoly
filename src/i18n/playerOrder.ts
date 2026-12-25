import type { Language } from './types'

type Texts = { open: string; title: string; hint: string; earlier: string; later: string; remove: string; place: string; removed: string; fewest: string }

export const playerOrderTexts: Record<Language, Texts> = {
  en: {
    open: 'Order and removal', title: 'Order of the players', hint: 'Sit in the same order around the table. The dice decide who starts; then it goes down this list.',
    earlier: 'Move {player} up', later: 'Move {player} down', remove: 'Remove {player}', place: '{player} is number {place} now.', removed: '{player} is not in the game any more.', fewest: 'A game needs two players.',
  },
  pl: {
    open: 'Kolejność i usuwanie', title: 'Kolejność graczy', hint: 'Usiądźcie w tej samej kolejności wokół stołu. Kto zaczyna, decydują kostki, a dalej idzie się w dół listy.',
    earlier: 'Przesuń wyżej: {player}', later: 'Przesuń niżej: {player}', remove: 'Usuń: {player}', place: '{player}: teraz miejsce {place}.', removed: '{player}: już poza grą.', fewest: 'Do gry potrzeba dwóch osób.',
  },
  es: {
    open: 'Orden y bajas', title: 'Orden de los jugadores', hint: 'Sentaos en el mismo orden alrededor de la mesa. Los dados deciden quién empieza y luego se sigue la lista hacia abajo.',
    earlier: 'Subir a {player}', later: 'Bajar a {player}', remove: 'Quitar a {player}', place: '{player} tiene ahora el número {place}.', removed: '{player} ya no juega.', fewest: 'Hacen falta dos jugadores.',
  },
}
