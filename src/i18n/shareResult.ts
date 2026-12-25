import type { Language } from './types'

export const shareResultTexts: Record<Language, { share: string; copied: string; failed: string }> = {
  en: { share: 'Share the result', copied: 'The result is copied. Paste it into a message.', failed: 'The result could not be copied.' },
  pl: { share: 'Udostępnij wynik', copied: 'Wynik skopiowany. Wklej go do wiadomości.', failed: 'Nie udało się skopiować wyniku.' },
  es: { share: 'Compartir el resultado', copied: 'Resultado copiado. Pégalo en un mensaje.', failed: 'No se pudo copiar el resultado.' },
}
