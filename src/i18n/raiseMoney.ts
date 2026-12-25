import type { Language } from './types'

export const raiseMoneyTexts: Record<Language, { raise: string; missing: string; back: string; buy: string; bail: string }> = {
  en: { raise: 'Raise the money', missing: 'Missing {amount}', back: 'Back', buy: 'Buy – {amount}', bail: 'Bail – {amount}' },
  pl: { raise: 'Zdobądź gotówkę', missing: 'Brakuje {amount}', back: 'Wróć', buy: 'Kup – {amount}', bail: 'Kaucja – {amount}' },
  es: { raise: 'Conseguir dinero', missing: 'Faltan {amount}', back: 'Volver', buy: 'Comprar – {amount}', bail: 'Fianza – {amount}' },
}
