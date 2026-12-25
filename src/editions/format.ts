import type { Edition } from './types'
import type { Language } from '../i18n/types'

export function formatCurrency(amount: number, edition: Edition, language: Language = 'en'): string {
  const { symbol, position, decimalSeparator, groupSeparator, fractionDigits } = edition.currency
  const parts = new Intl.NumberFormat(language, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    useGrouping: true,
  }).formatToParts(amount)
  const number = parts.map((part) => {
    if (part.type === 'group') return groupSeparator
    if (part.type === 'decimal') return decimalSeparator
    return part.value
  }).join('')
  // An amount never breaks over two lines.
  return (position === 'before' ? `${symbol}${number}` : `${number} ${symbol}`).replaceAll(' ', '\u00a0')
}

export function formatCardCurrency(text: string, edition: Edition, language: Language = 'en'): string {
  const format = (match: string, raw: string) => {
    const amount = Number.parseInt(raw.replace(/\D/g, ''), 10)
    return Number.isFinite(amount) ? formatCurrency(amount, edition, language) : match
  }
  return text
    .replace(/(?:\p{Sc}|zł)\s*(\d(?:[\d,.]*\d)?)/gu, format)
    .replace(/(\d(?:[\d,.]*\d)?)\s*(?:\p{Sc}|zł)/gu, (match, raw: string) => format(match, raw))
}
