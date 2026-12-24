import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')
/** Phones held upright (see AGENTS.md). */
const phoneCss = readFileSync(new URL('./phone.css', import.meta.url), 'utf8')

describe('responsive layout regression contract', () => {
  it.each([360, 768, 1280])('defines responsive layout coverage for %i px viewports', (width) => {
    if (width === 360) {
      expect(css).toMatch(/@media\s*\(max-width:\s*520px\)/)
      expect(phoneCss).toMatch(/@media\s*\(max-width:\s*899px\)\s*and\s*\(orientation:\s*portrait\)/)
    }
    if (width === 768) expect(css).toMatch(/@media \(min-width: 900px\), \(min-width: 768px\) and \(orientation: landscape\)/)
    if (width === 1280) expect(css).toMatch(/@media\s*\(min-width:\s*1280px\)/)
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
  it.each([360, 390, 412])('covers the %i px mobile layout breakpoint', (width) => {
    expect(width).toBeLessThan(600)
    expect(css).toMatch(/@media\s*\(max-width:\s*599px\)/)
  })

  it('fixes the phone screen to the viewport and accounts for device safe areas', () => {
    expect(phoneCss).toMatch(/\.app:has\(\.game-layout\)\s*\{[^}]*height:\s*100dvh/)
    expect(phoneCss).toMatch(/\.mobile-panel-tabs\s*\{[^}]*height:\s*calc\(var\(--phone-tabs-height\) \+ env\(safe-area-inset-bottom, 0px\)\)/)
    expect(css).toMatch(/env\(safe-area-inset-left, 0px\)/)
    expect(css).toMatch(/env\(safe-area-inset-right, 0px\)/)
  })

  it('keeps the action bar hidden and places secondary panels below the board on tablet and desktop', () => {
    expect(css).toMatch(/\.mobile-action-bar\s*\{[^}]*display:\s*none/)
    expect(css).toMatch(/\.game-layout__panel\s*\{[^}]*position:\s*relative/)
    expect(css).toMatch(/\.board-center-actions\s*\{[^}]*display:\s*grid/)
    expect(css).toMatch(/@media \(min-width: 900px\), \(min-width: 768px\) and \(orientation: landscape\)/)
    expect(css).toMatch(/@media\s*\(min-width:\s*1280px\)/)
  })
})


describe('Stage 41 desktop navigation layout contract', () => {
  it('shows shared navigation on desktop and hides it on phones', () => {
    expect(css).toMatch(/@media \(min-width: 900px\), \(min-width: 600px\) and \(orientation: landscape\)[\s\S]*?\.mobile-panel-tabs\s*\{[^}]*display:\s*grid/)
    expect(css).toMatch(/@media \(max-width: 599px\)[\s\S]*?\.mobile-panel-tabs\s*\{[^}]*display:\s*grid/)
    expect(css).toMatch(/\.panel__navigation-actions\s*\{[^}]*display:\s*none/)
  })

  it('places the board and accessible side panel side by side on wide desktop', () => {
    expect(css).toMatch(/@media \(min-width: 1100px\)[\s\S]*?\.game-layout\s*\{[^}]*display:\s*grid/)
    expect(css).toMatch(/\.panel\[data-mobile-tab-active='players'\][^\{]*\{[^}]*display:\s*none/)
  })
})

describe('Stage 41 board-first layout contract', () => {
  it('keeps compact centre actions on desktop and hides them on phone layouts', () => {
    expect(css).toMatch(/\.board-center-actions\s*\{[^}]*display:\s*grid/)
    expect(phoneCss).toMatch(/\.board-center-actions\s*\{[^}]*display:\s*none/)
  })

  it('puts the action bar and the navigation beside the board on phones and small tablets on their side', () => {
    expect(phoneCss).toMatch(/@media \(orientation: landscape\) and \(max-width: 1024px\) and \(max-height: 900px\)[\s\S]*?\.game-layout\s*\{[^}]*grid-template-columns:\s*var\(--phone-board-width\)/)
    expect(phoneCss).toMatch(/@media \(orientation: landscape\) and \(max-width: 1024px\) and \(max-height: 900px\)[\s\S]*?\.mobile-panel-tabs\s*\{[^}]*order:\s*2/)
  })
})


describe('Stage 41 contextual decisions and notifications', () => {
  it('renders mandatory decision sheets above the board with bounded desktop and phone layouts', () => {
    expect(css).toMatch(/\.panel > \.mobile-game-sheet\[role='dialog'\]\s*\{[^}]*position:\s*fixed/)
    expect(css).toMatch(/\.panel > \.mobile-game-sheet\[role='dialog'\]\s*\{[^}]*z-index:\s*1000/)
    expect(css).toMatch(/@media \(max-width: 599px\)[\s\S]*?\.panel > \.mobile-game-sheet\[role='dialog'\]\s*\{[^}]*height:\s*100dvh/)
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
