import type { Language } from './types'

/** Every person is bankrupt, and computers play on. */
export const peopleOutTexts: Record<Language, { note: string; result: string; watch: string }> = {
  en: { note: 'Only computers are still playing.', result: 'Show the result', watch: 'Keep watching' },
  pl: { note: 'Grają już tylko komputery.', result: 'Pokaż wynik', watch: 'Oglądaj dalej' },
  es: { note: 'Ya solo juegan ordenadores.', result: 'Ver el resultado', watch: 'Seguir mirando' },
}
