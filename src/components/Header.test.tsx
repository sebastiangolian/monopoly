import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Header from './Header'

describe('header version', () => {
  it('displays the application version and exposes the commit SHA as a tooltip', () => {
    const markup = renderToStaticMarkup(<Header title="Monopoly" language="en" />)

    expect(markup).toContain('Monopoly')
    expect(markup).toMatch(/v\d+\.\d+\.\d+/)
    expect(markup).toContain('title="Commit: ')
    expect(markup).toMatch(/aria-label="Version \d+\.\d+\.\d+, commit /)
  })
})

describe('language selector', () => {
  it('exposes an accessible selector with all supported languages', () => {
    const markup = renderToStaticMarkup(
      <Header title="Monopoly" language="pl" onLanguageChange={vi.fn()} />,
    )

    expect(markup).toContain('aria-label="Język"')
    expect(markup).toContain('<option value="en">Angielski</option>')
    expect(markup).toContain('<option value="pl" selected="">Polski</option>')
    expect(markup).toContain('<option value="es">Hiszpański</option>')
  })

  it('reports the selected language to the application', () => {
    const onLanguageChange = vi.fn()
    const element = Header({ title: 'Monopoly', language: 'en', onLanguageChange })
    const select = element.props.children[2].props.children[0].props.children[1]
    select.props.onChange({ target: { value: 'es' } })

    expect(onLanguageChange).toHaveBeenCalledWith('es')
  })
})

describe('phone game header', () => {
  it('shows the players in place of the title row and keeps language and version in the Settings menu', () => {
    const markup = renderToStaticMarkup(<Header title="Monopoly" language="en" hud={<p>Players</p>} settings={<p>Preference</p>} />)
    const menu = markup.slice(markup.indexOf('header__settings-menu'))

    expect(markup).toContain('<p>Players</p>')
    expect(markup.match(/aria-label="Language"/g)).toHaveLength(1)
    expect(menu).toContain('aria-label="Language"')
    expect(menu).toMatch(/v\d+\.\d+\.\d+/)
  })
})

describe('settings menu', () => {
  it('is absent without settings content', () => {
    const markup = renderToStaticMarkup(<Header title="Monopoly" language="en" />)
    expect(markup).not.toContain('header__settings')
  })

  it.each([
    ['en', 'Settings'],
    ['pl', 'Ustawienia'],
    ['es', 'Ajustes'],
  ] as const)('renders a collapsed %s menu that keeps its content mounted', (language, label) => {
    const markup = renderToStaticMarkup(<Header title="Monopoly" language={language} settings={<p>Preference</p>} />)
    expect(markup).toContain(`aria-expanded="false"`)
    expect(markup).toContain(`<span>${label}</span>`)
    expect(markup).toMatch(new RegExp(`role="group" aria-label="${label}" hidden="">\\s*<p>Preference</p>`))
  })
})
