import type { Language } from './types'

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
}

export const otherGamesTexts: Record<Language, Texts> = {
  en: { title: 'Unfinished games', round: 'Round {round}', play: 'Play on', remove: 'Delete', confirmRemove: 'Tap again to delete', of: '{action}: {players}', noRoom: 'There is no room to keep the saved game. Tap again to go on without it.' },
  pl: { title: 'Niedokończone partie', round: 'Runda {round}', play: 'Graj dalej', remove: 'Usuń', confirmRemove: 'Dotknij jeszcze raz, aby usunąć', of: '{action}: {players}', noRoom: 'Brak miejsca, aby zachować zapisaną grę. Dotknij jeszcze raz, aby grać bez niej.' },
  es: { title: 'Partidas sin terminar', round: 'Ronda {round}', play: 'Seguir', remove: 'Eliminar', confirmRemove: 'Toca otra vez para eliminar', of: '{action}: {players}', noRoom: 'No hay espacio para conservar la partida guardada. Toca otra vez para seguir sin ella.' },
}
