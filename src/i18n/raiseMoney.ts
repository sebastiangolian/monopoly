import type { Language } from './types'

export const raiseMoneyTexts: Record<Language, { short: string; raise: string; missing: string; back: string; buy: string; bail: string }> = {
  en: { short: 'You are {amount} short. A mortgage or a sold building can bring it in.', raise: 'Raise the money', missing: 'Missing {amount}', back: 'Back', buy: 'Buy – {amount}', bail: 'Bail – {amount}' },
  pl: { short: 'Brakuje Ci {amount}. Możesz coś zastawić albo sprzedać budynek.', raise: 'Zdobądź gotówkę', missing: 'Brakuje {amount}', back: 'Wróć', buy: 'Kup – {amount}', bail: 'Kaucja – {amount}' },
  es: { short: 'Te faltan {amount}. Puedes hipotecar algo o vender un edificio.', raise: 'Conseguir dinero', missing: 'Faltan {amount}', back: 'Volver', buy: 'Comprar – {amount}', bail: 'Fianza – {amount}' },
}
