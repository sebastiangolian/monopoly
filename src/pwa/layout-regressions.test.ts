import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

function luminance(hex: string): number {
  const channels = hex.match(/[\da-f]{2}/gi)!.map((channel) => parseInt(channel, 16) / 255)
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrastRatio(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

describe('Stage 32 visual regressions', () => {
  it('keeps the wake-lock hint at WCAG AA contrast against the Settings menu (Stage 53)', () => {
    const hintRule = css.match(/\.header__preference-hint\s*\{([^}]+)\}/)?.[1]
    const variable = hintRule?.match(/color:\s*var\((--[\w-]+)\)/)?.[1]
    // The first value in the file is the light one.
    const foreground = css.match(new RegExp(`${variable}:\\s*(#[\\da-f]{6})`, 'i'))?.[1]
    const menuRule = css.match(/\.header__settings-menu\s*\{([^}]+)\}/)?.[1]
    const background = menuRule?.match(/background:\s*var\(--color-surface,\s*(#[\da-f]{3,6})\)/i)?.[1]?.replace(/^#([\da-f])([\da-f])([\da-f])$/i, '#$1$1$2$2$3$3')

    expect(foreground).toBeDefined()
    expect(background).toBeDefined()
    expect(hintRule).not.toMatch(/opacity\s*:/)
    expect(contrastRatio(foreground!, background!)).toBeGreaterThanOrEqual(4.5)
  })
})
