import type { Language } from './types'

type Texts = {
  short: string
  mortgage: string
  sell: string
  raise: string
  chooseOther: string
  notEnough: string
  nothingToSell: string
  stillPayable: string
}

/** What a player who owes money can do about it. */
export const debtPlanTexts: Record<Language, Texts> = {
  en: {
    short: 'You are {amount} short.', mortgage: 'Mortgage: {spaces}.', sell: 'Sell buildings: {spaces}.',
    raise: 'Do it', chooseOther: 'Choose others',
    notEnough: 'Mortgaging and selling all brings in only {amount}. A trade may help.', nothingToSell: 'You have nothing to mortgage or sell.',
    stillPayable: 'You can still pay this debt with mortgages and sold buildings.',
  },
  pl: {
    short: 'Brakuje Ci {amount}.', mortgage: 'Zastaw: {spaces}.', sell: 'Sprzedaj budynki: {spaces}.',
    raise: 'Zrób to', chooseOther: 'Wybierz inaczej',
    notEnough: 'Zastaw i sprzedaż wszystkiego da tylko {amount}. Może pomóc wymiana.', nothingToSell: 'Nie masz czego zastawić ani sprzedać.',
    stillPayable: 'Ten dług możesz jeszcze spłacić: wystarczy coś zastawić albo sprzedać budynki.',
  },
  es: {
    short: 'Te faltan {amount}.', mortgage: 'Hipoteca: {spaces}.', sell: 'Vende edificios: {spaces}.',
    raise: 'Hacerlo', chooseOther: 'Elegir otra cosa',
    notEnough: 'Con hipotecas y ventas: solo {amount}. Quizá ayude un intercambio.', nothingToSell: 'No tienes nada que hipotecar ni vender.',
    stillPayable: 'Aún puedes pagar esta deuda con hipotecas y edificios vendidos.',
  },
}
