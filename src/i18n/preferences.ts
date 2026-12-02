import { resolveLanguage } from './index'
import type { Language } from './types'

export const LANGUAGE_STORAGE_KEY = 'monopoly-language'

type LanguageStorage = Pick<Storage, 'getItem' | 'setItem'>

export function readLanguagePreference(storage?: LanguageStorage): Language | null {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const value = target?.getItem(LANGUAGE_STORAGE_KEY)
    return value === 'pl' || value === 'es' || value === 'en' ? value : null
  } catch {
    return null
  }
}

export function persistLanguagePreference(language: Language, storage?: LanguageStorage): void {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    target?.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Language selection remains usable when browser storage is disabled.
  }
}

export function getInitialLanguage(browserLanguage?: string | null, storage?: LanguageStorage): Language {
  const saved = readLanguagePreference(storage)
  if (saved) return saved

  try {
    return resolveLanguage(browserLanguage ?? (typeof navigator === 'undefined' ? undefined : navigator.language))
  } catch {
    return 'en'
  }
}
