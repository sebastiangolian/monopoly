import type { Language } from './types'

export const headStartTexts: Record<Language, { title: string; hint: string; log: string }> = {
  en: { title: 'Head start: +{amount}', hint: 'More cash from the start, for example for a child.', log: 'Head start of {amount}: {players}.' },
  pl: { title: 'Fory na start: +{amount}', hint: 'Więcej gotówki od początku, na przykład dla dziecka.', log: 'Fory na start, {amount}: {players}.' },
  es: { title: 'Ventaja inicial: +{amount}', hint: 'Más dinero desde el principio, por ejemplo para un niño.', log: 'Ventaja inicial de {amount}: {players}.' },
}
