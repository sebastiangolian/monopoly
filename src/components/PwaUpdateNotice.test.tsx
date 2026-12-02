import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import PwaUpdateNotice from './PwaUpdateNotice'

describe('PwaUpdateNotice', () => {
  it('announces an available update accessibly and offers an explicit reload action', () => {
    const onApply = vi.fn()
    const html = renderToStaticMarkup(<PwaUpdateNotice error="" onApply={onApply} /> as ReactElement)

    expect(html).toContain('aria-label="Application update"')
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('A new version of Monopoly is available')
    expect(html).toContain('Reload to update')
    expect(onApply).not.toHaveBeenCalled()
  })

  it('exposes update failures as an alert without hiding the retry action', () => {
    const html = renderToStaticMarkup(
      <PwaUpdateNotice error="The update could not be applied." onApply={() => {}} />,
    )

    expect(html).toContain('role="alert"')
    expect(html).toContain('The update could not be applied.')
    expect(html).toContain('Reload to update')
  })
})
