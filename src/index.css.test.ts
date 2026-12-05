import css from './index.css?raw'
import { describe, expect, it } from 'vitest'

describe('shared visual system', () => {
  it('keeps player token and token-container rules consolidated', () => {
    const tokenRules = css.match(/^\.token\s*\{/gm) ?? []
    const tokenContainerRules = css.match(/^\.space__tokens\s*\{/gm) ?? []

    expect(
      tokenRules,
      `Expected exactly one top-level .token rule; found ${tokenRules.length}. Matches: ${JSON.stringify(tokenRules)}`,
    ).toHaveLength(1)
    expect(
      tokenContainerRules,
      `Expected exactly one top-level .space__tokens rule; found ${tokenContainerRules.length}. Matches: ${JSON.stringify(tokenContainerRules)}`,
    ).toHaveLength(1)
  })

  it('defines all shared button variants and interaction states', () => {
    for (const variant of ['primary', 'secondary', 'danger', 'ghost', 'icon']) {
      expect(css, `Missing shared button variant: ${variant}`).toContain(`button.button--${variant}`)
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
