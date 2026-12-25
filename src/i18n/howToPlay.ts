import type { Language } from './types'

export type HowToPlayTopic = 'turn' | 'buy' | 'build' | 'board' | 'trade' | 'debt' | 'jail'

type Help = { open: string; title: string; goal: string; topics: Record<HowToPlayTopic, { title: string; text: string }> }

/** The short help inside the game. The amounts are left out: they depend on the board. */
export const howToPlay: Record<Language, Help> = {
  en: {
    open: 'How to play', title: 'How to play',
    goal: 'Buy streets, collect rent and stay in the game when the others can no longer pay. With a limit of rounds or time the highest net worth wins.',
    topics: {
      turn: { title: 'Your turn', text: 'The green button is always the next step. You can also tap or click the dice. Doubles give you another roll, the third doubles in a row send you to Jail. The curved arrow takes back what you have just bought, built, sold or mortgaged.' },
      buy: { title: 'Buying and rent', text: 'You can buy a free space you land on. If you pass, it is auctioned, and you can bid too. On a space of another player you pay rent, unless it is mortgaged.' },
      build: { title: 'Houses and hotels', text: 'Own every street of a colour to build on it, one house at a time on each street. After four houses comes a hotel.' },
      board: { title: 'The board', text: 'Tap or click a space to see its price, owner and rents. Build or mortgage on your own space, ask for a trade on another player\'s. On a touch screen, spread two fingers or double-tap the table to zoom in.' },
      trade: { title: 'Trading', text: 'The button with two arrows beside the green one opens a trade. Give and ask for spaces, cash and Get Out of Jail Free cards. You can answer an offer with a counter-offer.' },
      debt: { title: 'Out of cash', text: 'The game proposes what to mortgage or sell so that you can pay; you can also choose in Properties. If that is not enough, you are bankrupt. You can raise money in the same way for a space you want to buy.' },
      jail: { title: 'Jail', text: 'Pay the bail, use a card or roll doubles to get out. After the third failed try you pay and move on.' },
    },
  },
  pl: {
    open: 'Jak grać', title: 'Jak grać',
    goal: 'Kupuj ulice, pobieraj czynsz i zostań w grze, gdy innych nie stać już na płacenie. Przy limicie rund albo czasu wygrywa największy majątek netto.',
    topics: {
      turn: { title: 'Twoja tura', text: 'Zielony przycisk to zawsze następny krok. Możesz też dotknąć albo kliknąć kości. Dublet daje dodatkowy rzut, a trzeci dublet z rzędu prowadzi do więzienia. Zagięta strzałka cofa ostatni zakup, budowę, sprzedaż albo zastaw.' },
      buy: { title: 'Kupno i czynsz', text: 'Wolne pole, na którym staniesz, możesz kupić. Gdy spasujesz, idzie na licytację i też możesz licytować. Na polu innego gracza płacisz czynsz, chyba że jest w hipotece.' },
      build: { title: 'Domy i hotele', text: 'Budujesz, gdy masz wszystkie ulice jednego koloru. Domy stawiasz po równo na każdej z nich, a po czterech domach przychodzi hotel.' },
      board: { title: 'Plansza', text: 'Dotknij albo kliknij pole, aby zobaczyć cenę, właściciela i czynsze. Na swoim polu zbudujesz dom albo weźmiesz hipotekę, na cudzym zaproponujesz wymianę. Na ekranie dotykowym rozsuń dwa palce albo dotknij stołu dwa razy, aby powiększyć planszę.' },
      trade: { title: 'Wymiana', text: 'Wymianę otwiera przycisk z dwiema strzałkami obok zielonego. Oddajesz i dostajesz pola, gotówkę i karty „Wyjdź z więzienia”. Na ofertę możesz odpowiedzieć kontrofertą.' },
      debt: { title: 'Brak gotówki', text: 'Gra podpowie, co zastawić albo sprzedać, żeby zapłacić. Możesz też wybrać w zakładce Nieruchomości. Jeśli to nie wystarczy, bankrutujesz. Tak samo zdobędziesz gotówkę na pole, które chcesz kupić.' },
      jail: { title: 'Więzienie', text: 'Wyjdziesz za kaucję, z kartą albo gdy wyrzucisz dublet. Po trzeciej nieudanej próbie płacisz kaucję i ruszasz.' },
    },
  },
  es: {
    open: 'Cómo jugar', title: 'Cómo jugar',
    goal: 'Compra calles, cobra alquileres y sigue en la partida cuando los demás ya no puedan pagar. Con límite de rondas o de tiempo gana el mayor patrimonio neto.',
    topics: {
      turn: { title: 'Tu turno', text: 'El botón verde es siempre el siguiente paso. También puedes tocar los dados o hacer clic en ellos. Los dobles te dan otra tirada, y los terceros dobles seguidos te llevan a la cárcel. La flecha curva deshace lo que acabas de comprar, construir, vender o hipotecar.' },
      buy: { title: 'Compras y alquiler', text: 'Puedes comprar la casilla libre en la que caes. Si pasas, sale a subasta y tú también puedes pujar. En la casilla de otro jugador pagas alquiler, salvo que esté hipotecada.' },
      build: { title: 'Casas y hoteles', text: 'Para construir necesitas todas las calles de un color. Las casas se reparten por igual, y después de cuatro casas llega un hotel.' },
      board: { title: 'El tablero', text: 'Toca una casilla o haz clic en ella para ver su precio, dueño y alquileres. En la tuya puedes construir o hipotecar; en la de otro, proponer un intercambio. En una pantalla táctil, separa dos dedos o toca la mesa dos veces para ampliar.' },
      trade: { title: 'Intercambios', text: 'El botón de las dos flechas, junto al verde, abre un intercambio. Das y pides casillas, efectivo y tarjetas para salir de la cárcel. A una oferta puedes responder con una contraoferta.' },
      debt: { title: 'Sin efectivo', text: 'El juego te propone qué hipotecar o vender para pagar; también puedes elegir en Propiedades. Si no basta, quedas en bancarrota. Así también consigues dinero para una casilla que quieres comprar.' },
      jail: { title: 'La cárcel', text: 'Sales pagando la fianza, con una tarjeta o sacando dobles. Tras el tercer intento fallido pagas y sigues.' },
    },
  },
}
