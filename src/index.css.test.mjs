import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Read the source file directly rather than relying on Vite's CSS query
// transformation. This test validates authored selectors, not bundled CSS.
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

describe('shared visual system', () => {
  it('keeps player token and token-container rules consolidated', () => {
    const tokenRules = css.match(/^\\.token\\s*\\{/gm) ?? []
    const tokenContainerRules = css.match(/^\\.space__tokens\\s*\\{/gm) ?? []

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
      const selector = `button.button--${variant}`
      expect(css, `Missing shared button variant ${variant}; selector ${JSON.stringify(selector)}; CSS length ${css.length}`).toContain(selector)
    }
    for (const selector of [
      'button:not(.space__details-trigger):disabled',
      'button:not(.space__details-trigger):focus-visible',
      '--color-disabled-bg',
      '--color-disabled-text',
    ]) {
      expect(css, `Missing button state/token selector ${JSON.stringify(selector)}; CSS length ${css.length}`).toContain(selector)
    }
  })

  it('styles native form controls, cards, dialogs and mobile sheets', () => {
    for (const selector of [
      'select, textarea',
      "input[type='checkbox'], input[type='radio']",
      'fieldset',
      '.panel__players li',
      '.space-dialog',
      '.mobile-game-sheet',
    ]) {
      expect(css, `Missing shared control/surface selector ${JSON.stringify(selector)}; CSS length ${css.length}`).toContain(selector)
    }
  })
})
