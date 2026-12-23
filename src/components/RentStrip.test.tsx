import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createGame } from '../game/rules'
import RentStrip from './RentStrip'

const render = (index: number) => renderToStaticMarkup(<RentStrip game={createGame(['Ann', 'Bob'])} index={index} language="en" />)

describe('RentStrip', () => {
  it('lists the rent of a street from an empty lot to a hotel, with spoken level names', () => {
    const markup = render(3) // Baltic Avenue
    expect(markup.match(/<dd>[^<]*<\/dd>/g)).toEqual(['$4', '$20', '$60', '$180', '$320', '$450'].map((rent) => `<dd>${rent}</dd>`))
    expect(markup).toContain('<span class="sr-only">4 houses</span>')
  })

  it('lists railroad rents and utility multipliers by the number owned', () => {
    expect(render(5).match(/<dd>[^<]*<\/dd>/g)).toEqual(['$25', '$50', '$100', '$200'].map((rent) => `<dd>${rent}</dd>`))
    expect(render(12).match(/<dd>[^<]*<\/dd>/g)).toEqual(['×4 🎲', '×10 🎲'].map((rent) => `<dd>${rent}</dd>`))
  })

  it('renders nothing for a space that cannot be bought', () => {
    expect(render(0)).toBe('')
  })
})
