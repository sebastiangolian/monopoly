import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(fileURLToPath(new URL('./index.css', import.meta.url)), 'utf8')

describe('shared visual system', () => {
  it('keeps player token and token-container rules consolidated', () => {
    expect(css.match(/^\\.token\\s*\\{/gm)).toHaveLength(1)
    expect(css.match(/^\\.space__tokens\\s*\\{/gm)).toHaveLength(1)
  })

  it('defines all shared button variants and interaction states', () => {
    for (const variant of ['primary', 'secondary', 'danger', 'ghost', 'icon']) {
      expect(css).toContain(`button.button--${variant}`)
    }
    expect(css).toContain('button:not(.space__details-trigger):disabled')
    expect(css).toContain('button:not(.space__details-trigger):focus-visible')
    expect(css).toContain('--color-disabled-bg')
    expect(css).toContain('--color-disabled-text')
  })

  it('styles native form controls, cards, dialogs and mobile sheets', () => {
    expect(css).toContain('select, textarea')
    expect(css).toContain("input[type='checkbox'], input[type='radio']")
    expect(css).toContain('fieldset')
    expect(css).toContain('.panel__players li')
    expect(css).toContain('.space-dialog')
    expect(css).toContain('.mobile-game-sheet')
  })
})
