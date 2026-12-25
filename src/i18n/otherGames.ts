import type { Language } from './types'
import { interpolate } from './ui'

type Texts = {
  title: string
  round: string
  play: string
  remove: string
  confirmRemove: string
  /** For screen readers: which game a button belongs to. */
  of: string
  /** The storage of the browser is full; a second tap goes on without keeping the saved game. */
  noRoom: string
  /** The list is full; a second tap deletes the oldest game. */
  tooMany: string
}

/** Why the saved game cannot simply wait; `players` are those of the oldest waiting game. */
export type KeepProblem = { result: 'too-many' | 'no-room'; count: number; players: string }

export const otherGamesTexts: Record<Language, Texts> = {
  en: { title: 'Unfinished games', round: 'Round {round}', play: 'Play on', remove: 'Delete', confirmRemove: 'Tap again to delete', of: '{action}: {players}, {when}', noRoom: 'There is no room to keep the saved game. Tap again to go on without it.', tooMany: '{count} games are waiting already. Tap again to delete the oldest one: {players}.' },
  pl: { title: 'Niedokończone partie', round: 'Runda {round}', play: 'Graj dalej', remove: 'Usuń', confirmRemove: 'Dotknij jeszcze raz, aby usunąć', of: '{action}: {players}, {when}', noRoom: 'Brak miejsca, aby zachować zapisaną grę. Dotknij jeszcze raz, aby grać bez niej.', tooMany: 'Liczba partii, które już czekają: {count}. Dotknij jeszcze raz, aby usunąć najstarszą: {players}.' },
  es: { title: 'Partidas sin terminar', round: 'Ronda {round}', play: 'Seguir', remove: 'Eliminar', confirmRemove: 'Toca otra vez para eliminar', of: '{action}: {players}, {when}', noRoom: 'No hay espacio para conservar la partida guardada. Toca otra vez para seguir sin ella.', tooMany: 'Ya esperan {count} partidas. Toca otra vez para eliminar la más antigua: {players}.' },
}

export function describeKeepProblem({ result, count, players }: KeepProblem, language: Language): string {
  const t = otherGamesTexts[language]
  return result === 'no-room' ? t.noRoom : interpolate(t.tooMany, { count, players })
}
