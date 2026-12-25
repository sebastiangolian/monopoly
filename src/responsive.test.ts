import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')
/** Phones held upright (see AGENTS.md). */
const phoneCss = readFileSync(new URL('./phone.css', import.meta.url), 'utf8')

describe('responsive layout regression contract', () => {
  it('has one layout for every screen: upright the actions are under the board, on its side beside it', () => {
    expect(phoneCss).toContain('@media (orientation: portrait), (orientation: landscape) {')
    expect(phoneCss).toMatch(/@media \(orientation: portrait\) \{/)
    expect(phoneCss).toMatch(/@media \(orientation: landscape\) \{/)
    // No screen is too wide for it.
    expect(css + phoneCss).not.toMatch(/899px|1099px|1100px/)
  })

  it('prevents application-wide horizontal overflow while allowing local table scrolling', () => {
    expect(css).toMatch(/html,\s*body\s*\{[^}]*overflow-x:\s*clip/)
    expect(css).toMatch(/\.app__main\s*\{[^}]*overflow-x:\s*clip/)
    expect(css).toMatch(/\.panel__standings-scroll\s*\{[^}]*overflow-x:\s*auto/)
    expect(css).toMatch(/\.panel__standings-scroll\s*\{[^}]*max-width:\s*100%/)
  })

  it('keeps the board labels readable at narrow widths', () => {
    expect(css).toMatch(/\.space\s*\{[^}]*font-size:\s*clamp\(10px/i)
    expect(css).toMatch(/\.space--corner\s*\{[^}]*font-size:\s*clamp\(10px/i)
    expect(css).toMatch(/@container\s*\(max-width:\s*920px\)/)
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
      '.panel__property-card',
      '.panel__auction-form',
      '.panel__trade-sides',
      '.panel__standings-scroll',
      '.space-dialog',
      '.setup',
    ]) expect(css).toContain(selector)

    expect(css).toMatch(/\.panel\s*\{[^}]*max-width:\s*100%/)
    expect(css).toMatch(/\.panel__property-header\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(css).toMatch(/\.space-dialog\s*\{[^}]*max-width:\s*100%/)
  })

  it('keeps keyboard focus visibly identifiable', () => {
    expect(css).toMatch(/\.panel :focus-visible,[\s\S]*?outline:\s*3px solid/)
  })
})


describe('Stage 29 mobile viewport contract', () => {
  it('fixes the phone screen to the viewport and accounts for device safe areas', () => {
    expect(phoneCss).toMatch(/\.app:has\(\.game-layout\)\s*\{[^}]*height:\s*100dvh/)
    expect(phoneCss).toMatch(/\.mobile-panel-tabs\s*\{[^}]*height:\s*calc\(var\(--phone-tabs-height\) \+ env\(safe-area-inset-bottom, 0px\)\)/)
    expect(css).toMatch(/env\(safe-area-inset-left, 0px\)/)
    expect(css).toMatch(/env\(safe-area-inset-right, 0px\)/)
  })
})

describe('Stage 41 board-first layout contract', () => {
  it('leaves the middle of the board to the table, with the actions in the bar', () => {
    expect(phoneCss).toMatch(/\.board-center-actions\s*\{[^}]*display:\s*none/)
  })

  it('puts the action bar and the navigation beside the board on a screen on its side', () => {
    expect(phoneCss).toMatch(/@media \(orientation: landscape\)[\s\S]*?\.game-layout\s*\{[^}]*grid-template-columns:\s*var\(--phone-board-width\)/)
    expect(phoneCss).toMatch(/@media \(orientation: landscape\)[\s\S]*?\.mobile-panel-tabs\s*\{[^}]*order:\s*2/)
  })
})


describe('Stage 41 contextual decisions and notifications', () => {
  it('renders mandatory decision sheets above the board with bounded layouts', () => {
    expect(css).toMatch(/\.panel > \.mobile-game-sheet\[role='dialog'\]\s*\{[^}]*position:\s*fixed/)
    expect(css).toMatch(/\.panel > \.mobile-game-sheet\[role='dialog'\]\s*\{[^}]*z-index:\s*1000/)
    expect(css).toMatch(/@media \(max-width: 599px\), \(orientation: portrait\)[\s\S]*?\.panel > \.mobile-game-sheet\[role='dialog'\]\s*\{[^}]*height:\s*100dvh/)
    expect(css).toMatch(/\.panel > \.mobile-game-sheet\[role='dialog'\]::before\s*\{[^}]*pointer-events:\s*auto/)
    expect(css).toMatch(/\.contextual-decision button:focus-visible\s*\{[^}]*outline:\s*3px solid/)
  })

  it('places informational notifications over the board centre, dismissible by tap', () => {
    expect(css).toMatch(/\.game-notification\s*\{[^}]*position:\s*absolute/)
    expect(css).toMatch(/\.game-notification\s*\{[^}]*top:\s*16%/)
    expect(css).toMatch(/\.game-notification\s*\{[^}]*cursor:\s*pointer/)
    expect(css).toMatch(/\.game-notification\s*\{[^}]*z-index:\s*900/)
  })
})
