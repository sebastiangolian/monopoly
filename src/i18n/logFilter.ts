import type { Language } from './types'

export const logFilterTexts: Record<Language, { label: string; everyone: string }> = {
  en: { label: 'Show the events of', everyone: 'Everyone' },
  pl: { label: 'Pokaż zdarzenia', everyone: 'Wszyscy' },
  es: { label: 'Mostrar los eventos de', everyone: 'Todos' },
}
