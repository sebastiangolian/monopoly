import type { Highlight } from '../game/highlights'
import type { Language } from './types'

/** What stood out in a finished game: a short label, and what happened. */
export const highlightTexts: Record<Language, { title: string } & Record<Highlight['kind'], { label: string; text: string }>> = {
  en: {
    title: 'Highlights',
    leader: { label: 'In the lead to the end', text: '{player}, from round {round}' },
    highestRent: { label: 'Highest rent', text: '{amount} for {space}, {debtor} to {creditor}' },
    bestSpace: { label: 'Most rent earned', text: '{space}, {amount}' },
    mostVisited: { label: 'Visited most often', text: '{space}, {count} times' },
    doubles: { label: 'Most doubles', text: '{player}, {count}' },
  },
  pl: {
    title: 'Najciekawsze w tej partii',
    leader: { label: 'Na prowadzeniu do końca', text: '{player}, od rundy {round}' },
    highestRent: { label: 'Najwyższy czynsz', text: '{amount} za {space}, płaci {debtor}, dostaje {creditor}' },
    bestSpace: { label: 'Najwięcej czynszu', text: '{space}, {amount}' },
    mostVisited: { label: 'Najczęściej odwiedzane', text: '{space}, {count} razy' },
    doubles: { label: 'Najwięcej dubletów', text: '{player}, {count}' },
  },
  es: {
    title: 'Lo más destacado',
    leader: { label: 'En cabeza hasta el final', text: '{player}, desde la ronda {round}' },
    highestRent: { label: 'Alquiler más alto', text: '{amount} por {space}, paga {debtor}, cobra {creditor}' },
    bestSpace: { label: 'Más alquiler', text: '{space}, {amount}' },
    mostVisited: { label: 'Casilla más visitada', text: '{space}, {count} veces' },
    doubles: { label: 'Más dobles', text: '{player}, {count}' },
  },
}
