import { createEdition } from './shared'

/** Spanish edition: cities of Spain; the cards are in the language of the player, as in the European edition. */
export const spainEdition = createEdition(
  'spain', 'España', 'Un viaje por las ciudades de España.',
  { symbol: '€', position: 'after', decimalSeparator: ',', groupSeparator: '.', fractionDigits: 0 },
  {
    0: 'SALIDA', 1: 'Badajoz', 2: 'Caja Común', 3: 'Cáceres', 4: 'IRPF',
    5: 'Estación Norte', 6: 'Albacete', 7: 'Suerte', 8: 'Murcia', 9: 'Alicante',
    10: 'Cárcel / Visitas', 11: 'Oviedo', 12: 'Eléctrica', 13: 'Gijón', 14: 'Santander',
    15: 'Estación Oeste', 16: 'León', 17: 'Caja Común', 18: 'Valladolid', 19: 'Salamanca',
    20: 'Aparcamiento Gratuito', 21: 'Córdoba', 22: 'Suerte', 23: 'Granada', 24: 'Sevilla',
    25: 'Estación Sur', 26: 'Pamplona', 27: 'Zaragoza', 28: 'Aguas', 29: 'Bilbao',
    30: 'A la Cárcel', 31: 'Palma', 32: 'Málaga', 33: 'Caja Común',
    34: 'Valencia', 35: 'Estación Este', 36: 'Suerte', 37: 'Barcelona',
    38: 'Tasa de Lujo', 39: 'Madrid',
  },
  undefined,
  {
    0: 'SALIDA', 1: 'Badaj.', 2: 'Caja', 3: 'Các.', 4: 'IRPF',
    5: 'E.Norte', 6: 'Albac.', 7: 'Suerte', 8: 'Murcia', 9: 'Alic.',
    10: 'Cárcel', 11: 'Oviedo', 12: 'Eléct.', 13: 'Gijón', 14: 'Sant.',
    15: 'E.Oeste', 16: 'León', 17: 'Caja', 18: 'Vallad.', 19: 'Salam.',
    20: 'Aparc.', 21: 'Córd.', 22: 'Suerte', 23: 'Gran.', 24: 'Sevilla',
    25: 'E.Sur', 26: 'Pampl.', 27: 'Zarag.', 28: 'Aguas', 29: 'Bilbao',
    30: 'A cárcel', 31: 'Palma', 32: 'Málaga', 33: 'Caja', 34: 'Valen.',
    35: 'E.Este', 36: 'Suerte', 37: 'Barc.', 38: 'Lujo', 39: 'Madrid',
  },
)
