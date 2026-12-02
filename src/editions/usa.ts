import { createEdition } from './shared'

/** The original USA board and classic economy; kept as the gameplay baseline. */
export const usaEdition = createEdition(
  'usa', 'USA', 'The original classic Monopoly board.', 
  { symbol: '$', position: 'before', decimalSeparator: '.', groupSeparator: ',', fractionDigits: 0 },
)
