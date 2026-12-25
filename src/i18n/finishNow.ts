import type { Language } from './types'

/** Ending a game before it is over by itself. */
export const finishNowTexts: Record<Language, { open: string; title: string; description: string; debt: string; confirm: string; afterRound: string; agreed: string; ended: string }> = {
  en: { open: 'Finish the game', title: 'Finish the game now?', description: 'The highest net worth wins. In the lead now: {player}, {amount}.', debt: 'What {player} owes is paid first.', confirm: 'Finish and show the result', afterRound: 'Play this round to its end', agreed: 'The players want to finish. This round is the last one.', ended: 'The game was finished early. The highest net worth wins.' },
  pl: { open: 'Zakończ partię', title: 'Zakończyć partię teraz?', description: 'Wygrywa największy majątek netto. Teraz prowadzi: {player}, {amount}.', debt: 'Najpierw zostanie spłacony dług gracza {player}.', confirm: 'Zakończ i pokaż wynik', afterRound: 'Dograj tę rundę do końca', agreed: 'Gracze chcą kończyć. Ta runda jest ostatnia.', ended: 'Partię zakończono wcześniej. Wygrywa największy majątek netto.' },
  es: { open: 'Terminar la partida', title: '¿Terminar la partida ahora?', description: 'Gana el mayor patrimonio neto. Ahora va en cabeza: {player}, {amount}.', debt: 'Antes se paga la deuda de {player}.', confirm: 'Terminar y ver el resultado', afterRound: 'Jugar esta ronda hasta el final', agreed: 'Los jugadores quieren terminar. Esta ronda es la última.', ended: 'La partida se terminó antes. Gana el mayor patrimonio neto.' },
}
