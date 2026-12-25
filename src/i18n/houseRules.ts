import { getEdition } from '../editions'
import { DEALT_SPACES, type HouseRule } from '../game/houseRules'
import type { Language } from './types'

type HouseRuleTexts = {
  title: string
  /** Shown beside the title while the classic rules apply. */
  none: string
  /** The heading in the help of a game that has some. */
  inThisGame: string
  /** The money that waits on Free Parking. */
  pot: string
  /** After the amount in the log. */
  fromPot: string
  /** On the purchase sheet instead of the words about an auction. */
  pass: string
  passHint: string
  /** In the log, when there was not enough cash to buy a space. */
  cannotAfford: string
  /** In the log, for a space nobody can buy before passing GO. */
  notYet: string
  /** In the log, for a visit to a space whose owner is in Jail. */
  rentWaived: string
  /** Instead of the rent of such a space: on the table, where the news says why, and in its details. */
  noRent: string
  ownerInJail: string
  /** In the help instead of the words about an auction. */
  buying: string
  /** In the log, for the spaces somebody got before the first turn. */
  dealt: string
  /** Under the length of the game, when it lasts until the first bankruptcy. */
  untilBankruptcy: string
  /** At the end of a game that a bankruptcy ended with several players left. */
  endedByBankruptcy: string
  /** Added to the rule about the first lap in a game with auctions. */
  firstLapAuctions: string
  rules: Record<HouseRule, { title: string; text: string }>
}

export const houseRuleTexts: Record<Language, HouseRuleTexts> = {
  en: {
    title: 'House rules', none: 'none', inThisGame: 'House rules in this game', pot: 'In the pot', fromPot: ' from the Free Parking pot',
    pass: 'Do not buy', passHint: 'If you do not buy it, the space stays with the bank.',
    cannotAfford: '{player} cannot afford {property}.',
    notYet: '{player} cannot buy {property} before passing {start}.', rentWaived: '{owner} is in Jail and gets no rent from {player} for {property}.', noRent: 'No rent', ownerInJail: 'No rent (in Jail)',
    buying: 'You can buy a free space you land on. If you do not, it stays with the bank. On a space of another player you pay rent, unless it is mortgaged.',
    dealt: '{player} starts with {properties}.', untilBankruptcy: 'Play until somebody goes bankrupt; the highest net worth wins.', endedByBankruptcy: 'The first bankruptcy ends the game. The highest net worth wins.',
    firstLapAuctions: 'Auctions are open to everyone.',
    rules: {
      parkingPot: { title: 'Free Parking pot', text: 'Taxes, bail and other payments to the bank wait on Free Parking for whoever lands there.' },
      doubleSalary: { title: 'Double pay on {start}', text: 'A roll that ends exactly on {start} pays twice.' },
      noAuctions: { title: 'No auctions', text: 'A space nobody buys stays with the bank.' },
      firstLap: { title: 'First lap without buying', text: 'You can buy the spaces you land on once you have passed {start}.' },
      noRentInJail: { title: 'No rent in Jail', text: 'A player in Jail collects no rent.' },
      dealtSpaces: { title: 'Spaces from the start', text: `Everyone gets ${DEALT_SPACES} random spaces for free. The game is shorter.` },
      firstBankruptcy: { title: 'Until the first bankruptcy', text: 'The game ends when somebody goes bankrupt. The highest net worth wins.' },
    },
  },
  pl: {
    title: 'Zasady domowe', none: 'brak', inThisGame: 'Zasady domowe w tej grze', pot: 'W puli', fromPot: ' z puli na parkingu',
    pass: 'Nie kupuj', passHint: 'Jeśli nie kupisz pola, zostaje w banku.',
    cannotAfford: 'Graczowi {player} brakuje gotówki na {property}.',
    notYet: '{player} nie może jeszcze kupić {property}: najpierw trzeba przejść przez {start}.', rentWaived: '{owner} siedzi w więzieniu i nie dostaje czynszu za {property}. Nie płaci: {player}.', noRent: 'Bez czynszu', ownerInJail: 'Bez czynszu (więzienie)',
    buying: 'Wolne pole, na którym staniesz, możesz kupić. Jeśli tego nie zrobisz, zostaje w banku. Na polu innego gracza płacisz czynsz, chyba że jest w hipotece.',
    dealt: '{player} dostaje na start: {properties}.', untilBankruptcy: 'Gra trwa do pierwszego bankructwa. Wygrywa największy majątek netto.', endedByBankruptcy: 'Pierwsze bankructwo kończy grę. Wygrywa największy majątek netto.',
    firstLapAuctions: 'Licytować może każdy.',
    rules: {
      parkingPot: { title: 'Pula na parkingu', text: 'Podatki, kaucje i inne wpłaty do banku czekają na tego, kto stanie na bezpłatnym parkingu.' },
      doubleSalary: { title: 'Podwójna wypłata na {start}', text: 'Rzut, który kończy się dokładnie na polu {start}, daje dwie wypłaty.' },
      noAuctions: { title: 'Bez licytacji', text: 'Pole, którego nikt nie kupi, zostaje w banku.' },
      firstLap: { title: 'Pierwsze okrążenie bez kupowania', text: 'Pola, na których stajesz, kupujesz dopiero po przejściu przez {start}.' },
      noRentInJail: { title: 'W więzieniu bez czynszu', text: 'Kto siedzi w więzieniu, nie dostaje czynszu.' },
      dealtSpaces: { title: 'Pola na start', text: `Każdy dostaje za darmo ${DEALT_SPACES} losowe pola. Gra jest krótsza.` },
      firstBankruptcy: { title: 'Do pierwszego bankructwa', text: 'Gra kończy się, gdy ktoś zbankrutuje. Wygrywa największy majątek netto.' },
    },
  },
  es: {
    title: 'Reglas de la casa', none: 'ninguna', inThisGame: 'Reglas de la casa en esta partida', pot: 'En el bote', fromPot: ' del bote del aparcamiento',
    pass: 'No comprar', passHint: 'Si no la compras, la casilla se queda en el banco.',
    cannotAfford: '{player} no tiene efectivo para {property}.',
    notYet: '{player} aún no puede comprar {property}: antes hay que pasar por {start}.', rentWaived: '{owner} está en la cárcel y no cobra a {player} el alquiler de {property}.', noRent: 'Sin alquiler', ownerInJail: 'Sin alquiler (cárcel)',
    buying: 'Puedes comprar la casilla libre en la que caes. Si no lo haces, se queda en el banco. En la casilla de otro jugador pagas alquiler, salvo que esté hipotecada.',
    dealt: '{player} empieza con {properties}.', untilBankruptcy: 'Se juega hasta la primera bancarrota. Gana el mayor patrimonio neto.', endedByBankruptcy: 'La primera bancarrota termina la partida. Gana el mayor patrimonio neto.',
    firstLapAuctions: 'En las subastas participan todos.',
    rules: {
      parkingPot: { title: 'Bote en el aparcamiento', text: 'Los impuestos, las fianzas y otros pagos al banco esperan a quien caiga en el aparcamiento gratuito.' },
      doubleSalary: { title: 'Doble paga en {start}', text: 'Una tirada que termina justo en {start} paga el doble.' },
      noAuctions: { title: 'Sin subastas', text: 'La casilla que nadie compra se queda en el banco.' },
      firstLap: { title: 'Primera vuelta sin comprar', text: 'Puedes comprar las casillas en las que caes después de pasar por {start}.' },
      noRentInJail: { title: 'Sin alquiler en la cárcel', text: 'Quien está en la cárcel no cobra alquileres.' },
      dealtSpaces: { title: 'Casillas al empezar', text: `Cada jugador recibe gratis ${DEALT_SPACES} casillas al azar. La partida es más corta.` },
      firstBankruptcy: { title: 'Hasta la primera bancarrota', text: 'La partida acaba cuando alguien quiebra. Gana el mayor patrimonio neto.' },
    },
  },
}

/** The name and the words of a rule; the corner is called what the board of the edition says, and `together` are all rules of the game. */
export function describeHouseRule(rule: HouseRule, editionId: string, language: Language, together: readonly HouseRule[] = []): { title: string; text: string } {
  const start = getEdition(editionId).spaces[0].space.name
  const { title, text } = houseRuleTexts[language].rules[rule]
  const auctions = rule === 'firstLap' && !together.includes('noAuctions') ? ` ${houseRuleTexts[language].firstLapAuctions}` : ''
  return { title: title.replace('{start}', start), text: text.replace('{start}', start) + auctions }
}
