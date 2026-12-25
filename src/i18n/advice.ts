import type { Language } from './types'

type Texts = {
  /** The switch in Settings and what it does. */
  setting: string
  settingHint: string
  completes: string
  blocks: string
  collects: string
  rent: string
  raise: string
  raiseToBuy: string
  pass: string
  passToBid: string
  bid: string
  dropValue: string
  dropCash: string
  payBail: string
  useJailCard: string
  leaveForRents: string
  leaveForLap: string
  staySafe: string
  stayCash: string
  stayLast: string
  house: string
  hotel: string
  trade: string
  worth: string
  askMore: string
  monopolyRisk: string
  unfavourable: string
}

export const adviceTexts: Record<Language, Texts> = {
  en: {
    setting: 'Hints', settingHint: 'What a hard computer would do in your place: when you buy, bid, trade, build or sit in Jail.',
    completes: 'Buy it: you will have the whole set.', blocks: 'Buy it: {player} needs only this one for the whole set.', collects: 'Buy it: you already have a part of this set.', rent: 'Buy it: you can afford it, and the others will pay you rent.',
    raise: 'Raise the money for the last one of your set, then pass: at the auction it may cost less.', raiseToBuy: 'Raise the money: you will have the whole set.',
    pass: 'Pass: too little cash would be left for rents.', passToBid: 'Pass and bid: at the auction it may cost less.',
    bid: 'Worth bidding up to {amount}.', dropValue: 'Drop out: it is not worth more to you.', dropCash: 'Drop out: keep your cash for rents.',
    payBail: 'Pay and go: there are still spaces to buy.', useJailCard: 'Use the card: there are still spaces to buy.', leaveForRents: 'Get out: in Jail you collect no rent.', leaveForLap: 'Get out: you can buy once you have passed {start}.', staySafe: 'Try doubles: in Jail you pay no rent.', stayCash: 'Try doubles: keep your cash for rents.', stayLast: 'Try doubles: after this try you leave Jail in any case.',
    house: 'Build a house: {space}', hotel: 'Build a hotel: {space}',
    trade: 'Propose a trade: {spaces} ({player})',
    worth: 'Accept: you get more than you give.', askMore: 'A good offer, but ask for more first: you lose nothing by it.', monopolyRisk: 'Reject: {player} would have a whole set, and pays too little for it.', unfavourable: 'Reject: you give more than you get.',
  },
  pl: {
    setting: 'Podpowiedzi', settingHint: 'Co na twoim miejscu zrobiłby trudny komputer: przy zakupie, licytacji, wymianie, budowaniu i w więzieniu.',
    completes: 'Kup: będziesz mieć cały komplet.', blocks: 'Kup: graczowi {player} brakuje do kompletu tylko tego pola.', collects: 'Kup: masz już część tego kompletu.', rent: 'Kup: stać cię, a inni będą płacić ci czynsz.',
    raise: 'Zdobądź gotówkę na ostatnie pole kompletu, a potem spasuj: na aukcji może być tańsze.', raiseToBuy: 'Zdobądź gotówkę: będziesz mieć cały komplet.',
    pass: 'Spasuj: zostałoby za mało gotówki na czynsze.', passToBid: 'Spasuj i licytuj: na aukcji może być tańsze.',
    bid: 'Warto licytować do {amount}.', dropValue: 'Zrezygnuj: dla ciebie nie jest warta więcej.', dropCash: 'Zrezygnuj: zachowaj gotówkę na czynsze.',
    payBail: 'Zapłać i wyjdź: są jeszcze pola do kupienia.', useJailCard: 'Użyj karty: są jeszcze pola do kupienia.', leaveForRents: 'Wyjdź: w więzieniu nie dostajesz czynszu.', leaveForLap: 'Wyjdź: kupować można dopiero po przejściu przez {start}.', staySafe: 'Rzucaj o dublet: w więzieniu nie płacisz czynszu.', stayCash: 'Rzucaj o dublet: zachowaj gotówkę na czynsze.', stayLast: 'Rzucaj o dublet: po tej próbie i tak wychodzisz z więzienia.',
    house: 'Postaw dom: {space}', hotel: 'Postaw hotel: {space}',
    trade: 'Zaproponuj wymianę: {spaces} ({player})',
    worth: 'Przyjmij: dostajesz więcej, niż oddajesz.', askMore: 'Dobra oferta, ale najpierw poproś o więcej: nic na tym nie stracisz.', monopolyRisk: 'Odrzuć: {player} będzie mieć cały komplet i płaci za niego za mało.', unfavourable: 'Odrzuć: oddajesz więcej, niż dostajesz.',
  },
  es: {
    setting: 'Consejos', settingHint: 'Lo que haría en tu lugar un ordenador difícil: al comprar, pujar, intercambiar, construir o en la cárcel.',
    completes: 'Cómprala: tendrás el grupo completo.', blocks: 'Cómprala: a {player} solo le falta esta para el grupo.', collects: 'Cómprala: ya tienes parte de este grupo.', rent: 'Cómprala: puedes pagarla y los demás te pagarán alquiler.',
    raise: 'Consigue el dinero para la última de tu grupo y luego pasa: en la subasta puede costar menos.', raiseToBuy: 'Consigue el dinero: tendrás el grupo completo.',
    pass: 'Pasa: te quedaría poco dinero para los alquileres.', passToBid: 'Pasa y puja: en la subasta puede costar menos.',
    bid: 'Vale la pena pujar hasta {amount}.', dropValue: 'Retírate: para ti no vale más.', dropCash: 'Retírate: guarda el dinero para los alquileres.',
    payBail: 'Paga y sal: aún quedan casillas por comprar.', useJailCard: 'Usa la carta: aún quedan casillas por comprar.', leaveForRents: 'Sal: en la cárcel no cobras alquileres.', leaveForLap: 'Sal: podrás comprar cuando pases por {start}.', staySafe: 'Intenta dobles: en la cárcel no pagas alquiler.', stayCash: 'Intenta dobles: guarda el dinero para los alquileres.', stayLast: 'Intenta dobles: tras este intento sales de la cárcel de todos modos.',
    house: 'Construye una casa: {space}', hotel: 'Construye un hotel: {space}',
    trade: 'Propón un intercambio: {spaces} ({player})',
    worth: 'Acepta: recibes más de lo que das.', askMore: 'Buena oferta, pero pide más primero: no pierdes nada.', monopolyRisk: 'Rechaza: {player} tendría un grupo completo y paga poco por él.', unfavourable: 'Rechaza: das más de lo que recibes.',
  },
}
