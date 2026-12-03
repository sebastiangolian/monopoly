import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import PwaInstallPrompt from './PwaInstallPrompt'

describe('PwaInstallPrompt', () => {
  it.each([
    ['en', 'Install app'],
    ['pl', 'Zainstaluj aplikację'],
    ['es', 'Instalar aplicación'],
  ] as const)('is inert during server rendering in %s until browser install capability is detected', (language, label) => {
    const markup = renderToStaticMarkup(<PwaInstallPrompt language={language} />)
    expect(markup).not.toContain(label)
  })
})
