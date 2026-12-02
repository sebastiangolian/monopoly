import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import PwaUpdateNotice from './PwaUpdateNotice'

describe('PwaUpdateNotice', () => {
  it.each([
    ['en', 'Application update', 'A new version is ready.', 'Refresh now'],
    ['pl', 'Aktualizacja aplikacji', 'Nowa wersja jest gotowa.', 'Odśwież teraz'],
    ['es', 'Actualización de la aplicación', 'Hay una nueva versión lista.', 'Actualizar ahora'],
  ] as const)('announces an available update in %s', (language, label, message, action) => {
    const onApply = vi.fn()
    const html = renderToStaticMarkup(
      <PwaUpdateNotice error="" language={language} onApply={onApply} /> as ReactElement,
    )

    expect(html).toContain(`aria-label="${label}"`)
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain(message)
    expect(html).toContain(action)
    expect(onApply).not.toHaveBeenCalled()
  })

  it.each([
    ['en', 'Monopoly updated to v1.2.3.'],
    ['pl', 'Zaktualizowano Monopoly do wersji v1.2.3.'],
    ['es', 'Monopoly se ha actualizado a la versión v1.2.3.'],
  ] as const)('announces the activated version in %s', (language, message) => {
    const html = renderToStaticMarkup(
      <PwaUpdateNotice error="" language={language} updatedVersion="1.2.3" onApply={() => {}} />,
    )

    expect(html).toContain(message)
    expect(html).not.toContain('Refresh now')
    expect(html).not.toContain('Odśwież teraz')
    expect(html).not.toContain('Actualizar ahora')
  })

  it('exposes update failures as an alert without hiding the retry action', () => {
    const html = renderToStaticMarkup(
      <PwaUpdateNotice error="The update could not be applied." language="en" onApply={() => {}} />,
    )

    expect(html).toContain('role="alert"')
    expect(html).toContain('The update could not be applied.')
    expect(html).toContain('Refresh now')
  })
})
