import type { Language } from './types'

type Texts = {
  /** The card beside the printed editions. */
  card: string
  /** The button under the editions while the own board is chosen. */
  edit: string
  title: string
  intro: string
  boardName: string
  /** The name of the board until the player types another one. */
  defaultName: string
  base: string
  railroads: string
  utilities: string
  /** For screen readers: the name field of a space, by the name it has on the printed board. */
  field: string
  repeated: string
  save: string
}

export const ownBoardTexts: Record<Language, Texts> = {
  en: {
    card: 'Your own', edit: 'Change the names', title: 'Your own board',
    intro: 'Name the spaces after your town, family or favourite places. An empty field keeps the printed name.',
    boardName: 'Name of the board', defaultName: 'Our board', base: 'Money and cards as in', railroads: 'Railroads', utilities: 'Utilities',
    field: 'New name for {space}', repeated: 'This name is already on the board.', save: 'Save the board',
  },
  pl: {
    card: 'Własna', edit: 'Zmień nazwy', title: 'Własna plansza',
    intro: 'Nazwij pola jak ulice swojego miasta, rodzinę albo ulubione miejsca. Puste pole zostawia nazwę z planszy.',
    boardName: 'Nazwa planszy', defaultName: 'Nasza plansza', base: 'Pieniądze i karty jak w edycji', railroads: 'Dworce', utilities: 'Przedsiębiorstwa',
    field: 'Nowa nazwa pola {space}', repeated: 'Ta nazwa już jest na planszy.', save: 'Zapisz planszę',
  },
  es: {
    card: 'Propio', edit: 'Cambiar los nombres', title: 'Tu propio tablero',
    intro: 'Pon a las casillas nombres de tu ciudad, tu familia o tus lugares favoritos. Un campo vacío deja el nombre impreso.',
    boardName: 'Nombre del tablero', defaultName: 'Nuestro tablero', base: 'Dinero y tarjetas como en', railroads: 'Estaciones', utilities: 'Servicios',
    field: 'Nuevo nombre de {space}', repeated: 'Este nombre ya está en el tablero.', save: 'Guardar el tablero',
  },
}
