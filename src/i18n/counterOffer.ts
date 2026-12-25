import type { Language } from './types'

export const counterOfferTexts: Record<Language, { open: string; title: string; description: string }> = {
  en: { open: 'Make a counter-offer', title: 'Counter-offer', description: 'Change the offer as you like it. {player} decides then.' },
  pl: { open: 'Złóż kontrofertę', title: 'Kontroferta', description: 'Zmień ofertę tak, jak Ci odpowiada. Decyduje potem {player}.' },
  es: { open: 'Hacer una contraoferta', title: 'Contraoferta', description: 'Cambia la oferta a tu gusto. Después decide {player}.' },
}
