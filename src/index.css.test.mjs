import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Read the source file directly rather than relying on Vite's CSS query
// transformation. This test validates authored selectors, not bundled CSS.
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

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

  it('defines design tokens and all shared button variants and interaction states', () => {
    for (const token of [
      '--color-primary',
      '--color-surface',
      '--color-text-strong',
      '--color-border',
      '--radius-md',
      '--shadow-md',
      '--font-size-md',
      '--space-4',
    ]) {
      expect(css, `Missing shared design token ${token}`).toContain(token)
    }

    for (const variant of ['primary', 'secondary', 'danger', 'ghost', 'icon']) {
      const selector = `button.button--${variant}`
      expect(css, `Missing shared button variant ${variant}; selector ${JSON.stringify(selector)}; CSS length ${css.length}`).toContain(selector)
    }

    for (const selector of [
      'button:not(:disabled):not(.space__details-trigger):hover',
      'button:not(.space__details-trigger):focus-visible',
      'button:not(.space__details-trigger):disabled',
      '--color-disabled-bg',
      '--color-disabled-text',
    ]) {
      expect(css, `Missing button state/token selector ${JSON.stringify(selector)}; CSS length ${css.length}`).toContain(selector)
    }
  })

  it('styles native form controls, cards, panels, dialogs and mobile sheets', () => {
    for (const selector of [
      "input:not([type='checkbox']):not([type='radio'])",
      "input[type='checkbox']",
      "input[type='radio']",
      'select',
      'textarea',
      'fieldset',
      '.panel__players li',
      '.panel__property-item',
      '.card-draw',
      '.game-log',
      '.panel__auction',
      '.panel__trade',
      '.space-dialog',
      '.panel > .mobile-game-sheet[role=\'dialog\']',
    ]) {
      expect(css, `Missing shared control/surface selector ${JSON.stringify(selector)}; CSS length ${css.length}`).toContain(selector)
    }
  })
})

describe('Stage 47 board label responsiveness', () => {
  it('keeps phone labels visible at a 10px minimum and uses compact edition names', () => {
    expect(css).toMatch(/@container\s*\(max-width:\s*460px\)\s*\{[^}]*\.board \.space__name\s*\{\s*display:\s*block;\s*font-size:\s*10px;/s)
    expect(css).toContain('.board .space__name-full { display: none; }')
    expect(css).toContain('.board .space__name-abbreviation { display: inline; }')
    expect(css).not.toMatch(/@container\s*\(max-width:\s*460px\)\s*\{\s*\.board \.space__name\s*\{\s*display:\s*none;/s)
  })

  it('defines container-responsive spacing for desktop, tablet and phone boards', () => {
    expect(css).toMatch(/@container\s*\(min-width:\s*780px\)/)
    expect(css).toMatch(/@container\s*\(min-width:\s*600px\)\s*and\s*\(max-width:\s*779px\)/)
    expect(css).toMatch(/@container\s*\(max-width:\s*599px\)/)
    expect(css).toMatch(/@container\s*\(max-width:\s*420px\)/)
  })
})
