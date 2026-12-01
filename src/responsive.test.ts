import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

describe('responsive layout regression contract', () => {
  it.each([360, 768, 1280])('defines responsive layout coverage for %i px viewports', (width) => {
    if (width === 360) {
      expect(css).toMatch(/@media\s*\(max-width:\s*520px\)/)
      expect(css).toMatch(/@media\s*\(max-width:\s*360px\)/)
    }
    if (width === 768) expect(css).toMatch(/@media\s*\(min-width:\s*768px\)/)
    if (width === 1280) expect(css).toMatch(/@media\s*\(min-width:\s*1280px\)/)
  })

  it('prevents application-wide horizontal overflow while allowing local table scrolling', () => {
    expect(css).toMatch(/html,\s*body\s*\{[^}]*overflow-x:\s*clip/)
    expect(css).toMatch(/\.app__main\s*\{[^}]*overflow-x:\s*clip/)
    expect(css).toMatch(/\.panel__standings-scroll\s*\{[^}]*overflow-x:\s*auto/)
    expect(css).toMatch(/\.panel__standings-scroll\s*\{[^}]*max-width:\s*100%/)
  })

  it('keeps the board labels readable at narrow widths', () => {
    expect(css).toMatch(/\.space\s*\{[^}]*font-size:\s*clamp\(7\.5px/i)
    expect(css).toMatch(/\.space--corner\s*\{[^}]*font-size:\s*clamp\(8\.5px/i)
    expect(css).toMatch(/@container\s*\(max-width:\s*520px\)/)
  })

  it('provides at least 44 px controls and touch-friendly checkbox and radio labels', () => {
    expect(css).toMatch(/button:not\(\.space__details-trigger\),\s*select,\s*textarea,\s*input[^}]*min-height:\s*2\.75rem/)
    expect(css).toMatch(/button:not\(\.space__details-trigger\)\s*\{[^}]*min-width:\s*2\.75rem/)
    expect(css).toMatch(/input\[type='checkbox'\],[\s\S]*?min-width:\s*1\.5rem;[\s\S]*?min-height:\s*1\.5rem/)
    expect(css).toMatch(/label:has\(> input\[type='checkbox'\]\)[\s\S]*?min-height:\s*2\.75rem/)
    expect(css).toMatch(/\.panel__trade-check\s*\{[^}]*min-height:\s*2\.75rem/)
  })

  it('covers the primary interactive screens with wrapping and bounded layouts', () => {
    for (const selector of [
      '.panel',
      '.panel__properties li',
      '.panel__auction-form',
      '.panel__trade-sides',
      '.panel__standings-scroll',
      '.space-dialog',
      '.setup',
    ]) expect(css).toContain(selector)

    expect(css).toMatch(/\.panel\s*\{[^}]*max-width:\s*100%/)
    expect(css).toMatch(/\.panel__properties li\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(css).toMatch(/\.space-dialog\s*\{[^}]*max-width:\s*100%/)
  })

  it('keeps keyboard focus visibly identifiable', () => {
    expect(css).toMatch(/\.panel :focus-visible,[\s\S]*?outline:\s*3px solid/)
  })
})
