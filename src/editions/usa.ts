import { createEdition } from './shared'

/** The original USA board and classic economy; kept as the gameplay baseline. */
export const usaEdition = createEdition(
  'usa', 'USA', 'The original classic Monopoly board.',
  { symbol: '$', position: 'before', decimalSeparator: '.', groupSeparator: ',', fractionDigits: 0 },
  undefined,
  undefined,
  {
    4: 'Income Tax', 5: 'Reading RR', 10: 'Jail', 12: 'Electric Co.',
    15: 'Pennsylvania RR', 20: 'Free Parking', 25: 'B. & O. RR',
    28: 'Water Works', 30: 'Go to Jail', 35: 'Short Line RR', 38: 'Luxury Tax',
  },
)
