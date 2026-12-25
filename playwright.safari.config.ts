import base from './playwright.config'

// The main flows once more in WebKit, the engine of Safari and of every browser on an iPhone. The other tests set the
// size of the text or press Tab, which works differently there.
export default {
  ...base,
  fullyParallel: true,
  testMatch: ['computer-trades', 'computer-trading', 'stage-31-mobile-flows', 'stage-50-trade-dialog', 'trade-from-board', 'phone-auction', 'phone-decision-sheets', 'phone-jail', 'saved-game-kept', 'two-windows', 'safari-controls', 'undo', 'raise-money', 'sell-colour', 'counter-offer'].map((name) => `**/${name}.pw.ts`),
  projects: [{ name: 'webkit', use: { browserName: 'webkit' as const } }],
}
