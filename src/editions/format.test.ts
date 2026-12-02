import { describe, expect, it } from 'vitest'
import { europeEdition, polandEdition, usaEdition } from './index'
import { formatCardCurrency, formatCurrency } from './format'

describe('edition currency formatting', () => {
  it('formats the USA currency before the amount', () => {
    expect(formatCurrency(1500, usaEdition, 'en')).toBe('$1,500')
  })

  it('formats European currency after the amount with edition separators', () => {
    expect(formatCurrency(1500, europeEdition, 'en')).toBe('1.500 €')
  })

  it('formats Polish currency after the amount with a space group separator', () => {
    expect(formatCurrency(1500, polandEdition, 'pl')).toBe('1 500 zł')
  })

  it('formats currency amounts embedded in card descriptions', () => {
    expect(formatCardCurrency('Collect $200 and pay $50.', polandEdition, 'en')).toBe('Collect 200 zł and pay 50 zł.')
    expect(formatCardCurrency('Otrzymujesz 1000 zł.', polandEdition, 'pl')).toBe('Otrzymujesz 1 000 zł.')
  })
})
