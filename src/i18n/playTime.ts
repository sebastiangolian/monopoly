import type { Language } from './types'

/** A game that ends after an agreed time of play. */
export const playTimeTexts: Record<Language, { byRounds: string; byTime: string; minutes: string; hint: string; left: string; lastRound: string; log: string; ended: string }> = {
  en: { byRounds: 'Rounds', byTime: 'Time', minutes: '{count} min', hint: 'When the time is up, the round is played to its end. Then the highest net worth wins. Time away from the game does not count.', left: '{count} min left', lastRound: 'Last round', log: 'The time is up. This round is the last one.', ended: 'The time is up. The highest net worth wins.' },
  pl: { byRounds: 'Rundy', byTime: 'Czas', minutes: '{count} min', hint: 'Po upływie czasu gracze kończą rundę. Wtedy wygrywa największy majątek netto. Przerwy w grze się nie liczą.', left: 'Jeszcze {count} min', lastRound: 'Ostatnia runda', log: 'Czas minął. Ta runda jest ostatnia.', ended: 'Czas minął. Wygrywa największy majątek netto.' },
  es: { byRounds: 'Rondas', byTime: 'Tiempo', minutes: '{count} min', hint: 'Al acabar el tiempo se termina la ronda. Entonces gana el mayor patrimonio neto. Las pausas no cuentan.', left: 'Restante: {count} min', lastRound: 'Última ronda', log: 'Se acabó el tiempo. Esta ronda es la última.', ended: 'Se acabó el tiempo. Gana el mayor patrimonio neto.' },
}
