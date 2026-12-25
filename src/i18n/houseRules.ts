import type { HouseRule } from '../game/houseRules'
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
  rules: Record<HouseRule, { title: string; text: string }>
}

export const houseRuleTexts: Record<Language, HouseRuleTexts> = {
  en: {
    title: 'House rules', none: 'none', inThisGame: 'House rules in this game', pot: 'In the pot', fromPot: ' from the Free Parking pot',
    pass: 'Do not buy', passHint: 'If you do not buy it, the space stays with the bank.',
    rules: {
      parkingPot: { title: 'Free Parking pot', text: 'Taxes, bail and other payments to the bank wait on Free Parking for whoever lands there.' },
      doubleSalary: { title: 'Double pay on GO', text: 'A roll that ends exactly on GO pays twice.' },
      noAuctions: { title: 'No auctions', text: 'A space nobody buys stays with the bank.' },
    },
  },
  pl: {
    title: 'Zasady domowe', none: 'brak', inThisGame: 'Zasady domowe w tej grze', pot: 'W puli', fromPot: ' z puli na parkingu',
    pass: 'Nie kupuj', passHint: 'Jeśli nie kupisz pola, zostaje w banku.',
    rules: {
      parkingPot: { title: 'Pula na parkingu', text: 'Podatki, kaucje i inne wpłaty do banku czekają na tego, kto stanie na bezpłatnym parkingu.' },
      doubleSalary: { title: 'Podwójna wypłata na GO', text: 'Rzut, który kończy się dokładnie na GO, daje dwie wypłaty.' },
      noAuctions: { title: 'Bez licytacji', text: 'Pole, którego nikt nie kupi, zostaje w banku.' },
    },
  },
  es: {
    title: 'Reglas de la casa', none: 'ninguna', inThisGame: 'Reglas de la casa en esta partida', pot: 'En el bote', fromPot: ' del bote del aparcamiento',
    pass: 'No comprar', passHint: 'Si no la compras, la casilla se queda en el banco.',
    rules: {
      parkingPot: { title: 'Bote en el aparcamiento', text: 'Los impuestos, las fianzas y otros pagos al banco esperan a quien caiga en el aparcamiento gratuito.' },
      doubleSalary: { title: 'Doble paga en GO', text: 'Una tirada que termina justo en GO paga el doble.' },
      noAuctions: { title: 'Sin subastas', text: 'La casilla que nadie compra se queda en el banco.' },
    },
  },
}
