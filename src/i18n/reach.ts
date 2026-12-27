import type { Language } from './types'

type Texts = { title: string; chance: string }

export const reachTexts: Record<Language, Texts> = {
  en: { title: 'Next roll ends here', chance: '{player}: {percent}%' },
  pl: { title: 'Trafi tu następnym rzutem', chance: '{player}: {percent}%' },
  es: { title: 'Cae aquí en la próxima tirada', chance: '{player}: {percent} %' },
}
