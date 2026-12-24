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
    0: 'START', 1: 'Dublin', 2: 'Chest', 3: 'Edin.', 4: 'Tax',
    5: 'N.Stn.', 6: 'Amst.', 7: 'Chance', 8: 'Rott.', 9: 'Bruss.',
    10: 'Jail', 11: 'Paris', 12: 'Power', 13: 'Lyon', 14: 'Mars.',
    15: 'W.Stn.', 16: 'Berlin', 17: 'Chest', 18: 'Hamb.', 19: 'Munich',
    20: 'Park', 21: 'Rome', 22: 'Chance', 23: 'Milan', 24: 'Ven.',
    25: 'S.Stn.', 26: 'Madrid', 27: 'Barc.', 28: 'Water', 29: 'Lisb.',
    30: 'Go Jail', 31: 'Vien.', 32: 'Prag.', 33: 'Chest', 34: 'Buda.',
    35: 'E.Stn.', 36: 'Chance', 37: 'Lond.', 38: 'Lux. Tax', 39: 'Zurich',
  },
)
