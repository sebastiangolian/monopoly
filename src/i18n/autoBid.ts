import type { Language } from './types'

/** Bidding for a person against computers. */
export const autoBidTexts: Record<Language, { limit: string; bid: string; outbid: string }> = {
  en: { limit: 'Bid for me up to (maximum {maximum})', bid: 'Bid for me', outbid: 'Your limit of {amount} is no longer enough. Raise it or drop out.' },
  pl: { limit: 'Licytuj za mnie do (maksimum {maximum})', bid: 'Licytuj za mnie', outbid: 'Limit {amount} już nie wystarcza. Podnieś go albo się wycofaj.' },
  es: { limit: 'Pujar por mí hasta (máximo {maximum})', bid: 'Pujar por mí', outbid: 'Tu límite de {amount} ya no basta. Súbelo o retírate.' },
}
