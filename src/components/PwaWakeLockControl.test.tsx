import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { getDictionary } from '../i18n'
import PwaWakeLockControl from './PwaWakeLockControl'

describe('PwaWakeLockControl', () => {
  it.each([
    ['en', 'Keep screen awake during game'],
    ['pl', 'Nie wygaszaj ekranu podczas gry'],
    ['es', 'Mantener la pantalla activa durante la partida'],
  ] as const)('renders the opt-in preference in %s', (language, label) => {
    const html = renderToStaticMarkup(<PwaWakeLockControl language={language} /> as ReactElement)
    expect(html).toContain(label)
    expect(html).toContain('type="checkbox"')
    expect(html).toContain(getDictionary(language).pwa.wakeLockUnavailable)
  })
})
