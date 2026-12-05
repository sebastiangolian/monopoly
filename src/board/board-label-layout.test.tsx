import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { getEdition } from '../editions'
import { createGame } from '../game/rules'
import Board from '../components/Board'
import type { Language } from '../i18n/types'

describe('board label rendering contract', () => {
  it.each(['usa', 'europe', 'poland'] as const)('renders all 40 labels with full names and edition abbreviations for %s', (editionId) => {
    const edition = getEdition(editionId)
    const markup = renderToStaticMarkup(<Board game={createGame(['Alice', 'Bob'], { editionId })} />)

    expect(markup.match(/class="space__name"/g)).toHaveLength(40)
    for (const { space, abbreviation } of edition.spaces) {
      expect(markup).toContain(`<span class="space__name-full">${escapeHtml(space.name)}</span>`)
      expect(markup).toContain(`<span class="space__name-abbreviation" aria-hidden="true">${escapeHtml(abbreviation ?? space.name)}</span>`)
    }
  })

  it.each(['en', 'pl', 'es'] as const satisfies readonly Language[])('sets the correct language on every board label in %s', (language) => {
    for (const editionId of ['usa', 'europe', 'poland'] as const) {
      const markup = renderToStaticMarkup(<Board game={createGame(['Alice', 'Bob'], { editionId })} language={language} />)
      expect(markup.match(new RegExp(`class="space__name" lang="${language}"`, 'g'))).toHaveLength(40)
    }
  })
})

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
}
