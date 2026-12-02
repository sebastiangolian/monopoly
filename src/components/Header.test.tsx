import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Header from './Header'

describe('language selector and app version', () => {
  it.each([
    ['en', 'Language'],
    ['pl', 'Język'],
    ['es', 'Idioma'],
  ] as const)('shows the same version and commit metadata in %s', (language, label) => {
    const markup = renderToStaticMarkup(
      <Header title="Monopoly" language={language} onLanguageChange={vi.fn()} />,
    )

    expect(markup).toContain(`aria-label="${label}"`)
    expect(markup).toContain(`v${__APP_VERSION__}`)
    expect(markup).toContain(`title="Commit: ${__APP_COMMIT_SHA__}"`)
    expect(markup).toContain('<option value="en">')
    expect(markup).toContain('<option value="pl"')
    expect(markup).toContain('<option value="es">')
  })

  it('reports the selected language to the application', () => {
    const onLanguageChange = vi.fn()
    const element = Header({ title: 'Monopoly', language: 'en', onLanguageChange })
    const select = element.props.children[1].props.children[1]
    select.props.onChange({ target: { value: 'es' } })

    expect(onLanguageChange).toHaveBeenCalledWith('es')
  })
})
