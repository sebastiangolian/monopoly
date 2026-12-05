import { createEdition } from './shared'

/** The original USA board and classic economy; kept as the gameplay baseline. */
export const usaEdition = createEdition(
  'usa', 'USA', 'The original classic Monopoly board.',
  { symbol: '$', position: 'before', decimalSeparator: '.', groupSeparator: ',', fractionDigits: 0 },
  undefined,
  undefined,
  {
    1: 'Med. Ave', 3: 'Comm. Chest', 4: 'Income Tax', 5: 'Reading RR', 6: 'Orient. Ave', 9: 'Conn. Ave', 10: 'Jail', 11: 'St. Charl.',
    12: 'Elec. Co.', 13: 'States Ave', 14: 'Virg. Ave', 15: 'Penn. RR',
    16: 'St. James', 17: 'Comm. Chest', 18: 'Tenn. Ave', 19: 'New York',
    20: 'Free Parking', 21: 'Kent. Ave', 23: 'Ind. Ave', 24: 'Ill. Ave', 25: 'B. & O. RR', 26: 'Atl. Ave', 27: 'Vent. Ave', 28: 'Water Works', 29: 'Marv. Gdns', 30: 'Go to Jail',
    31: 'Pacific', 32: 'N. Carol.', 33: 'Comm. Chest', 34: 'Penn. Ave',
    35: 'Short Line RR', 38: 'Luxury Tax',
  },
)
