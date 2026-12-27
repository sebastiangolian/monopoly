import type { Language } from './types'

type Texts = { title: string; chance: string; risk: string }

export const reachTexts: Record<Language, Texts> = {
  en: { title: 'Next roll ends here', chance: '{player}: {percent}%', risk: 'Your next roll may cost more: {percent}%, up to {amount}.' },
  pl: { title: 'Trafi tu następnym rzutem', chance: '{player}: {percent}%', risk: 'Następny rzut może kosztować więcej: {percent}%, do {amount}.' },
  es: { title: 'Cae aquí en la próxima tirada', chance: '{player}: {percent} %', risk: 'La próxima tirada puede costar más: {percent} %, hasta {amount}.' },
}
