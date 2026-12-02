import type { CurrencyFormat, Edition } from './types'

/**
 * Format an amount using the selected edition's currency conventions.
 * The edition controls symbol placement, grouping/decimal separators and precision;
 * locale selection is derived from those separators rather than the UI language.
 */
export function formatCurrency(amount: number, currency: CurrencyFormat): string {
  if (!Number.isFinite(amount)) return String(amount)

  const locale = currency.decimalSeparator === ','
    ? (currency.groupSeparator === '.' ? 'de-DE' : 'pl-PL')
    : 'en-US'
  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: currency.fractionDigits,
    maximumFractionDigits: currency.fractionDigits,
    useGrouping: true,
  }).format(amount)
  return currency.position === 'before'
    ? `${currency.symbol}${number}`
    : `${number} ${currency.symbol}`
}

/** Convenience wrapper for game state consumers. */
export function formatEditionCurrency(amount: number, edition: Pick<Edition, 'currency'>): string {
  return formatCurrency(amount, edition.currency)
}
