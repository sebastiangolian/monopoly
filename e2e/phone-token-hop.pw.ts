import { test, expect } from './fixtures'

// The playing piece hops from space to space instead of jumping, and stands on its own space.

test.describe('412x780', () => {
  test.use({ viewport: { width: 412, height: 780 }, hasTouch: true, isMobile: true, e2eConfig: { dice: [4, 5] } })

  test('the token is animated between the spaces and ends on the right one', async ({ game, page }) => {
    await game.startGame()
    await page.evaluate(() => {
      const hops: string[] = []
      const animate = Element.prototype.animate
      Element.prototype.animate = function (...args) {
        if (this.classList.contains('token--moving')) hops.push(String((args[0] as Keyframe[])[0].transform))
        return animate.apply(this, args)
      }
      ;(window as unknown as { hops: string[] }).hops = hops
    })
    await game.roll()
    await expect(page.locator('.token--moving')).toHaveCount(0, { timeout: 8_000 })
    const hops = await page.evaluate(() => (window as unknown as { hops: string[] }).hops)
    expect(hops.length, `one hop per space: ${JSON.stringify(hops)}`).toBeGreaterThanOrEqual(9)

    // Nine spaces from GO is Connecticut Avenue; the token stands on its inner edge.
    const place = await page.evaluate(() => {
      const token = document.querySelector('.token.is-active')!
      const [piece, space] = [token.getBoundingClientRect(), token.closest('.space')!.getBoundingClientRect()]
      return { name: token.closest('.space')!.getAttribute('aria-label'), above: Math.round(space.top - piece.top), size: Math.round(piece.height), centred: Math.abs(piece.left + piece.width / 2 - space.left - space.width / 2) < 3 }
    })
    expect(place.name).toContain('Connecticut Avenue')
    expect(place.size, JSON.stringify(place)).toBeGreaterThanOrEqual(24)
    expect(place.above, JSON.stringify(place)).toBeLessThan(place.size)
    expect(place.centred, JSON.stringify(place)).toBe(true)
  })
})

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 412, height: 780 }, e2eConfig: { dice: [3, 4] } })

  test('the token does not hop', async ({ game, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await game.startGame()
    await game.roll()
    expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.id === 'token-hop').length)).toBe(0)
  })
})
