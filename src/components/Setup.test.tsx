import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import Setup from './Setup'

describe('Setup defaults', () => {
  it('keeps only the selected previous players when the new game starts', () => {
    const onStart = vi.fn()
    const markup = renderToStaticMarkup(
      <Setup initialNames={['Alice', 'Bob', 'Cara', 'Dan']} initialCount={2} onStart={onStart} />,
    )

    expect(markup).toContain('<option value="2" selected="">2</option>')
    expect(markup).toContain('value="Alice"')
    expect(markup).toContain('value="Bob"')
    expect(markup).not.toContain('value="Cara"')
    expect(markup).not.toContain('value="Dan"')
  })

  it('prefills the previous player count and names', () => {
    const markup = renderToStaticMarkup(
      <Setup initialNames={['Alice', 'Bob', 'Cara']} initialCount={3} onStart={vi.fn()} />,
    )

    expect(markup).toContain('<option value="3" selected="">3</option>')
    expect(markup).toContain('value="Alice"')
    expect(markup).toContain('value="Bob"')
    expect(markup).toContain('value="Cara"')
  })
  it.each([
    ['en', 'Player 1 name'],
    ['pl', 'Imię gracza 1'],
    ['es', 'Nombre del jugador 1'],
  ] as const)('uses localized default player names for %s', (language, playerName) => {
    const markup = renderToStaticMarkup(<Setup language={language} onStart={vi.fn()} />)
    expect(markup).toContain(`aria-label="${playerName}"`)
    expect(markup).toContain(`value="${playerName}"`)
  })

})
