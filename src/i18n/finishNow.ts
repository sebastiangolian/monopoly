import type { Language } from './types'

/** Ending a game before it is over by itself. */
export const finishNowTexts: Record<Language, { open: string; title: string; description: string; debt: string; confirm: string; ended: string }> = {
  en: { open: 'Finish the game', title: 'Finish the game now?', description: 'The highest net worth wins. In the lead now: {player}, {amount}.', debt: 'What {player} owes is paid first.', confirm: 'Finish and show the result', ended: 'The game was finished early. The highest net worth wins.' },
  pl: { open: 'Zakończ partię', title: 'Zakończyć partię teraz?', description: 'Wygrywa największy majątek netto. Teraz prowadzi: {player}, {amount}.', debt: 'Najpierw zostanie spłacony dług gracza {player}.', confirm: 'Zakończ i pokaż wynik', ended: 'Partię zakończono wcześniej. Wygrywa największy majątek netto.' },
  es: { open: 'Terminar la partida', title: '¿Terminar la partida ahora?', description: 'Gana el mayor patrimonio neto. Ahora va en cabeza: {player}, {amount}.', debt: 'Antes se paga la deuda de {player}.', confirm: 'Terminar y ver el resultado', ended: 'La partida se terminó antes. Gana el mayor patrimonio neto.' },
}
