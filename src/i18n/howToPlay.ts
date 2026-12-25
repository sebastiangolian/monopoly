import type { Language } from './types'

export type HowToPlayTopic = 'turn' | 'buy' | 'build' | 'board' | 'trade' | 'debt' | 'jail'

type Help = { open: string; title: string; goal: string; topics: Record<HowToPlayTopic, { title: string; text: string }> }

/** The short help inside the game. The amounts are left out: they depend on the board. */
export const howToPlay: Record<Language, Help> = {
  en: {
    open: 'How to play', title: 'How to play',
    goal: 'Buy streets, collect rent and stay in the game when the others can no longer pay. With a round limit the highest net worth wins.',
    topics: {
      turn: { title: 'Your turn', text: 'The green button is always the next step; on a phone you can tap the dice as well. Doubles give you another roll, the third doubles in a row send you to Jail.' },
      buy: { title: 'Buying and rent', text: 'You can buy a free space you land on. If you pass, it is auctioned, and you can bid too. On a space of another player you pay rent, unless it is mortgaged.' },
      build: { title: 'Houses and hotels', text: 'Own every street of a colour to build on it, one house at a time on each street. After four houses comes a hotel.' },
      board: { title: 'The board', text: 'Tap a space to see its price, owner and rents. Build or mortgage on your own space, ask for a trade on another player\'s. On a phone, spread two fingers or double-tap the table to zoom in.' },
      trade: { title: 'Trading', text: '“Propose trade”, on a phone the button with two arrows, opens a trade. Give and ask for spaces, cash and Get Out of Jail Free cards.' },
      debt: { title: 'Out of cash', text: 'Sell houses or mortgage spaces in Properties, then pay. If that is not enough, you are bankrupt.' },
      jail: { title: 'Jail', text: 'Pay the bail, use a card or roll doubles to get out. After the third failed try you pay and move on.' },
    },
  },
  pl: {
    open: 'Jak grać', title: 'Jak grać',
    goal: 'Kupuj ulice, pobieraj czynsz i zostań w grze, gdy innych nie stać już na płacenie. Przy limicie rund wygrywa największy majątek netto.',
    topics: {
      turn: { title: 'Twoja tura', text: 'Zielony przycisk to zawsze następny krok, a na telefonie możesz też dotknąć kości. Dublet daje dodatkowy rzut, a trzeci dublet z rzędu prowadzi do więzienia.' },
      buy: { title: 'Kupno i czynsz', text: 'Wolne pole, na którym staniesz, możesz kupić. Gdy spasujesz, idzie na licytację i też możesz licytować. Na polu innego gracza płacisz czynsz, chyba że jest w hipotece.' },
      build: { title: 'Domy i hotele', text: 'Budujesz, gdy masz wszystkie ulice jednego koloru. Domy stawiasz po równo na każdej z nich, a po czterech domach przychodzi hotel.' },
      board: { title: 'Plansza', text: 'Dotknij pola, aby zobaczyć cenę, właściciela i czynsze. Na swoim polu zbudujesz dom albo weźmiesz hipotekę, na cudzym zaproponujesz wymianę. Na telefonie rozsuń dwa palce albo dotknij stołu dwa razy, aby powiększyć planszę.' },
      trade: { title: 'Wymiana', text: 'Wymianę otwiera „Zaproponuj wymianę”, a na telefonie przycisk z dwiema strzałkami. Oddajesz i dostajesz pola, gotówkę i karty „Wyjdź z więzienia”.' },
      debt: { title: 'Brak gotówki', text: 'Sprzedaj domy albo zastaw pola w zakładce Nieruchomości i zapłać. Jeśli to nie wystarczy, bankrutujesz.' },
      jail: { title: 'Więzienie', text: 'Wyjdziesz za kaucję, z kartą albo gdy wyrzucisz dublet. Po trzeciej nieudanej próbie płacisz kaucję i ruszasz.' },
    },
  },
  es: {
    open: 'Cómo jugar', title: 'Cómo jugar',
    goal: 'Compra calles, cobra alquileres y sigue en la partida cuando los demás ya no puedan pagar. Con límite de rondas gana el mayor patrimonio neto.',
    topics: {
      turn: { title: 'Tu turno', text: 'El botón verde es siempre el siguiente paso; en el teléfono también puedes tocar los dados. Los dobles te dan otra tirada, y los terceros dobles seguidos te llevan a la cárcel.' },
      buy: { title: 'Compras y alquiler', text: 'Puedes comprar la casilla libre en la que caes. Si pasas, sale a subasta y tú también puedes pujar. En la casilla de otro jugador pagas alquiler, salvo que esté hipotecada.' },
      build: { title: 'Casas y hoteles', text: 'Para construir necesitas todas las calles de un color. Las casas se reparten por igual, y después de cuatro casas llega un hotel.' },
      board: { title: 'El tablero', text: 'Toca una casilla para ver su precio, dueño y alquileres. En la tuya puedes construir o hipotecar; en la de otro, proponer un intercambio. En el teléfono, separa dos dedos o toca la mesa dos veces para ampliar.' },
      trade: { title: 'Intercambios', text: '«Proponer intercambio», en el teléfono el botón de las dos flechas, abre un intercambio. Das y pides casillas, efectivo y tarjetas para salir de la cárcel.' },
      debt: { title: 'Sin efectivo', text: 'Vende casas o hipoteca casillas en Propiedades y paga. Si no basta, quedas en bancarrota.' },
      jail: { title: 'La cárcel', text: 'Sales pagando la fianza, con una tarjeta o sacando dobles. Tras el tercer intento fallido pagas y sigues.' },
    },
  },
}
