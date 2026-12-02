import { describe, expect, it, vi } from 'vitest'
import { formatNumber } from './format'
import {
  getInitialLanguage,
  LANGUAGE_STORAGE_KEY,
  persistLanguagePreference,
  readLanguagePreference,
} from './preferences'

function storage(initial: string | null = null) {
  let value = initial
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, next: string) => { value = next }),
  }
}

describe('language preferences', () => {
  it('uses a saved supported language before the browser locale', () => {
    expect(getInitialLanguage('es-MX', storage('pl'))).toBe('pl')
  })

  it.each([
    ['pl-PL', 'pl'],
    ['es-MX', 'es'],
    ['en-GB', 'en'],
    ['fr-FR', 'en'],
  ] as const)('detects %s as %s when there is no saved preference', (locale, expected) => {
    expect(getInitialLanguage(locale, storage())).toBe(expected)
  })

  it('ignores unsupported stored values and falls back to the browser locale', () => {
    expect(getInitialLanguage('es-ES', storage('fr'))).toBe('es')
  })

  it('reads and writes the stable preference key', () => {
    const target = storage()
    persistLanguagePreference('es', target)
    expect(target.setItem).toHaveBeenCalledWith(LANGUAGE_STORAGE_KEY, 'es')
    expect(readLanguagePreference(target)).toBe('es')
  })

  it('does not throw when storage access is unavailable', () => {
    const target = {
      getItem: vi.fn(() => { throw new Error('blocked') }),
      setItem: vi.fn(() => { throw new Error('blocked') }),
    }
    expect(readLanguagePreference(target)).toBeNull()
    expect(() => persistLanguagePreference('pl', target)).not.toThrow()
    expect(getInitialLanguage('pl-PL', target)).toBe('pl')
  })
})

describe('locale-aware number formatting', () => {
  it('formats numbers using the active language while keeping currency symbols separate', () => {
    for (const language of ['en', 'pl', 'es'] as const) {
      expect(formatNumber(1234567, language)).toBe(new Intl.NumberFormat(language).format(1234567))
    }
    expect(formatNumber(1234567, 'pl')).not.toBe(formatNumber(1234567, 'en'))
    expect('
  })
})
 + formatNumber(1234567, 'pl')).toBe('
  })
})
 + new Intl.NumberFormat('pl').format(1234567))
  })
})
