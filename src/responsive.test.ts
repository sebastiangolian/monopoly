import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'))
  return match?.[1] ?? ''
}

describe('responsive layout regression contract', () => {
  it.each([360, 768, 1280])('defines responsive layout coverage for %i px viewports', (width) => {
    if (width === 360) {
      expect(css).toMatch(/@media\\s*\\(max-width:\\s*520px\\)/)
      expect(css).toMatch(/@media\\s*\\(max-width:\\s*360px\\)/)
    }
    if (width === 768) expect(css).toMatch(/@media\\s*\\(min-width:\\s*768px\\)/)
    if (width === 1280) expect(css).toMatch(/@media\\s*\\(min-width:\\s*1280px\\)/)
  })

  it('prevents application-wide horizontal overflow while allowing local table scrolling', () => {
    expect(rule('html,\\nbody')).toMatch(/overflow-x:\\s*clip/)
    expect(rule('.app__main')).toMatch(/overflow-x:\\s*clip/)
    expect(rule('.panel__standings-scroll')).toMatch(/overflow-x:\\s*auto/)
    expect(rule('.panel__standings-scroll')).toMatch(/max-width:\\s*100%/)
  })

  it('keeps the board labels readable at narrow widths', () => {
    expect(css).toMatch(/\\.space\\s*\\{[^}]*font-size:\\s*clamp\\(7\\.5px/i)
    expect(css).toMatch(/\\.space--corner\\s*\\{[^}]*font-size:\\s*clamp\\(8\\.5px/i)
    expect(css).toMatch(/@container\\s*\\(max-width:\\s*520px\\)/)
  })

  it('provides at least 44 px controls and touch-friendly checkbox and radio labels', () => {
    expect(css).toMatch(/button:not\\(\\.space__details-trigger\\),\\s*select,\\s*textarea,\\s*input[^}]*min-height:\\s*2\\.75rem/)
    expect(css).toMatch(/button:not\\(\\.space__details-trigger\\)\\s*\\{[^}]*min-width:\\s*2\\.75rem/)
    expect(css).toMatch(/input\\[type='checkbox'\\],[\\s\\S]*?min-width:\\s*1\\.5rem;[\\s\\S]*?min-height:\\s*1\\.5rem/)
    expect(css).toMatch(/label:has\\(> input\\[type='checkbox'\\]\\)[\\s\\S]*?min-height:\\s*2\\.75rem/)
    expect(css).toMatch(/\\.panel__trade-check\\s*\\{[^}]*min-height:\\s*2\\.75rem/)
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
    ]) {
      expect(css).toContain(selector)
    }
    expect(rule('.panel')).toMatch(/max-width:\\s*100%/)
    expect(rule('.panel__properties li')).toMatch(/flex-wrap:\\s*wrap/)
    expect(rule('.space-dialog')).toMatch(/max-width:\\s*100%/)
  })

  it('keeps keyboard focus visibly identifiable', () => {
    expect(css).toMatch(/\\.panel :focus-visible,[\\s\\S]*?outline:\\s*3px solid/)
  })
})
