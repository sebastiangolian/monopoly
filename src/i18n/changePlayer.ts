import type { Language } from './types'

type Texts = {
  open: string
  /** For screen readers: whose button it is. */
  openFor: string
  title: string
  intro: string
  name: string
  who: string
  /** Why the last person cannot be replaced by a computer. */
  lastPerson: string
  save: string
}

export const changePlayerTexts: Record<Language, Texts> = {
  en: { open: 'Change player', openFor: 'Change the player {player}', title: 'Change the player', intro: 'Somebody has to go, or wants to join? The money, the spaces and the turn stay as they are.', name: 'Name', who: 'Who plays', lastPerson: 'At least one player must be human.', save: 'Save' },
  pl: { open: 'Zmień gracza', openFor: 'Zmień gracza {player}', title: 'Zmiana gracza', intro: 'Ktoś musi iść albo chce dołączyć? Pieniądze, pola i kolejka zostają bez zmian.', name: 'Imię', who: 'Kto gra', lastPerson: 'Co najmniej jeden gracz musi być człowiekiem.', save: 'Zapisz' },
  es: { open: 'Cambiar jugador', openFor: 'Cambiar al jugador {player}', title: 'Cambiar de jugador', intro: '¿Alguien tiene que irse o quiere unirse? El dinero, las casillas y el turno no cambian.', name: 'Nombre', who: 'Quién juega', lastPerson: 'Al menos un jugador debe ser una persona.', save: 'Guardar' },
}
