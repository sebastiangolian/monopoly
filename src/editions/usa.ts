import { createEdition } from './shared'

/** The original USA board and classic economy; kept as the gameplay baseline. */
export const usaEdition = createEdition(
  'usa', 'USA', 'The original classic Monopoly board.',
  { symbol: '$', position: 'before', decimalSeparator: '.', groupSeparator: ',', fractionDigits: 0 },
  undefined,
  undefined,
  {
    0: 'GO', 1: 'Med.', 2: 'Chest', 3: 'Balt.', 4: 'Tax', 5: 'Read. RR',
    6: 'Orient.', 7: 'Chance', 8: 'Verm.', 9: 'Conn.', 10: 'Jail',
    11: 'St. Ch.', 12: 'Elec.', 13: 'States', 14: 'Virg.', 15: 'Penn RR',
    16: 'St. J.', 17: 'Chest', 18: 'Tenn.', 19: 'N.Y.', 20: 'Park',
    21: 'Kent.', 22: 'Chance', 23: 'Ind.', 24: 'Ill.', 25: 'B&O RR',
    26: 'Atl.', 27: 'Vent.', 28: 'Water', 29: 'Marv.', 30: 'Go Jail',
    31: 'Pac.', 32: 'N.C.', 33: 'Chest', 34: 'Penn.', 35: 'Short',
    36: 'Chance', 37: 'Park Pl.', 38: 'Lux. Tax', 39: 'B\'walk',
  },
)
