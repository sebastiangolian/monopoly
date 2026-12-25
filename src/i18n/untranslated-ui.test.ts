import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const componentFiles = [
  '../components/Board.tsx',
  '../components/PhoneStatus.tsx',
  '../components/GameNotifications.tsx',
  '../components/GameLog.tsx',
  '../components/GamePanel.tsx',
  '../components/AuctionSheet.tsx',
  '../components/BankruptcyNotice.tsx',
  '../components/DebtSheet.tsx',
  '../components/GameOverSheet.tsx',
  '../components/JailSheet.tsx',
  '../components/PlayersTab.tsx',
  '../components/PropertiesTab.tsx',
  '../components/PurchaseSheet.tsx',
  '../components/TradeSheet.tsx',
  '../components/Header.tsx',
  '../components/Setup.tsx',
] as const

function sourceOf(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

describe('visible UI localization guard', () => {
  it('does not leave literal text nodes in shared UI components', () => {
    for (const path of componentFiles) {
      const source = sourceOf(path)
      const literalText = [...source.matchAll(/>\s*([A-Za-z][^<>{}\n]*?)\s*</g)]
        .map((match) => match[1].trim())
        // The next line of a type, as in `sheetRef: Ref<HTMLElement>`, is not text.
        .filter((text) => text.length > 0 && !text.startsWith('Array.from') && !/^\w+\??: \w+$/.test(text))

      expect(literalText, path + ' contains untranslated JSX text').toEqual([])
    }
  })

  it('does not hard-code accessible names, tooltips, placeholders or image descriptions', () => {
    const userFacingAttributes = /\b(aria-label|aria-description|title|placeholder|alt)\s*=\s*(["'])(.*?)\2/g

    for (const path of componentFiles) {
      const source = sourceOf(path)
      const literals = [...source.matchAll(userFacingAttributes)]
        .map((match) => `${match[1]}="${match[3]}"`)

      expect(literals, path + ' contains untranslated user-facing attributes').toEqual([])
    }
  })
})
