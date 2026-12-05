import { createEdition } from './shared'

/** European city edition; classic pricing is retained as a starting point. */
export const europeEdition = createEdition(
  'europe', 'Europe', 'A tour of iconic European cities.',
  { symbol: '€', position: 'after', decimalSeparator: ',', groupSeparator: '.', fractionDigits: 0 },
  {
    1: 'Dublin', 3: 'Edinburgh',
    6: 'Amsterdam', 8: 'Rotterdam', 9: 'Brussels',
    11: 'Paris', 13: 'Lyon', 14: 'Marseille',
    16: 'Berlin', 18: 'Hamburg', 19: 'Munich',
    21: 'Rome', 23: 'Milan', 24: 'Venice',
    26: 'Madrid', 27: 'Barcelona', 29: 'Lisbon',
    31: 'Vienna', 32: 'Prague', 34: 'Budapest',
    37: 'London', 39: 'Zurich',
    5: 'North Station', 15: 'West Station', 25: 'South Station', 35: 'East Station',
    12: 'Power Company', 28: 'Water Company',
    0: 'START', 10: 'Jail / Visiting', 20: 'Free Parking', 30: 'Go To Jail',
    4: 'Income Tax', 38: 'Luxury Tax',
  },
  undefined,
  {
    1: 'Dublin', 3: 'Edinb.', 6: 'Amsterd.', 8: 'Rotterd.', 9: 'Brussels',
    11: 'Paris', 13: 'Lyon', 14: 'Marseil.', 16: 'Berlin', 17: 'Comm. Chest',
    18: 'Hamburg', 19: 'Munich', 21: 'Rome', 23: 'Milan', 24: 'Venice',
    26: 'Madrid', 27: 'Barc.', 29: 'Lisbon', 31: 'Vienna', 32: 'Prague', 33: 'Comm. Chest',
    34: 'Budapest', 37: 'London', 39: 'Zurich',
    5: 'N. Station', 10: 'Jail / Visit', 12: 'Power Co.', 15: 'W. Station',
    25: 'S. Station', 28: 'Water Co.', 30: 'Go to Jail', 35: 'E. Station',
    38: 'Luxury Tax',
  },
)
