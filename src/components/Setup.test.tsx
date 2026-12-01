import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import Setup from './Setup'

describe('Setup defaults', () => {
  it('prefills the previous player count and names', () => {
    const markup = renderToStaticMarkup(
      <Setup initialNames={['Alice', 'Bob', 'Cara']} initialCount={3} onStart={vi.fn()} />,
    )

    expect(markup).toContain('<option value="3" selected="">3</option>')
    expect(markup).toContain('value="Alice"')
    expect(markup).toContain('value="Bob"')
    expect(markup).toContain('value="Cara"')
  })
})
