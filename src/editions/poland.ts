import { createEdition } from './shared'

/** Polish edition: Polish board and card wording is edition content, not UI locale. */
export const polandEdition = createEdition(
  'poland', 'Polska', 'Klasyczna plansza z polskimi miastami.',
  { symbol: 'zł', position: 'after', decimalSeparator: ',', groupSeparator: ' ', fractionDigits: 0 },
  {
    0: 'START', 1: 'Gdańsk', 2: 'Kasa Społeczna', 3: 'Szczecin', 4: 'Podatek Dochodowy',
    5: 'Dworzec Północny', 6: 'Bydgoszcz', 7: 'Szansa', 8: 'Toruń', 9: 'Olsztyn',
    10: 'Więzienie / Odwiedziny', 11: 'Poznań', 12: 'Elektrownia', 13: 'Łódź', 14: 'Lublin',
    15: 'Dworzec Zachodni', 16: 'Wrocław', 17: 'Kasa Społeczna', 18: 'Katowice', 19: 'Opole',
    20: 'Bezpłatny Parking', 21: 'Kraków', 22: 'Szansa', 23: 'Rzeszów', 24: 'Kielce',
    25: 'Dworzec Południowy', 26: 'Białystok', 27: 'Gdynia', 28: 'Wodociągi', 29: 'Częstochowa',
    30: 'Idź do Więzienia', 31: 'Warszawa', 32: 'Gorzów Wielkopolski', 33: 'Kasa Społeczna',
    34: 'Zielona Góra', 35: 'Dworzec Wschodni', 36: 'Szansa', 37: 'Zakopane',
    38: 'Podatek Luksusowy', 39: 'Sopot',
  },
  {
    chance: ["Przejdź na START. Otrzymujesz 200 zł.","Przejdź na Kielce.","Przejdź na Poznań.","Przejdź do najbliższej elektrowni lub wodociągów.","Przejdź do najbliższej stacji. Zapłać właścicielowi podwójny czynsz.","Przejdź do najbliższej stacji. Zapłać właścicielowi podwójny czynsz.","Bank wypłaca Ci dywidendę w wysokości 50 zł.","Wyjdź bezpłatnie z więzienia. Zachowaj tę kartę.","Cofnij się o 3 pola.","Idziesz do więzienia. Nie przechodzisz przez START i nie otrzymujesz 200 zł.","Mandat za przekroczenie prędkości. Zapłać 15 zł.","Udaj się na Dworzec Północny.","Udaj się na Sopot.","Wybrano Cię na przewodniczącego zarządu. Zapłać każdemu graczowi 50 zł.","Twoja pożyczka budowlana dojrzała. Otrzymujesz 150 zł.","Przeprowadź remont wszystkich swoich budynków: zapłać 25 zł za każdy dom i 100 zł za każdy hotel."],
    communityChest: ["Przejdź na START. Otrzymujesz 200 zł.","Błąd banku na Twoją korzyść. Otrzymujesz 200 zł.","Opłata lekarska. Zapłać 50 zł.","Ze sprzedaży akcji otrzymujesz 50 zł.","Wyjdź bezpłatnie z więzienia. Zachowaj tę kartę.","Idziesz do więzienia. Nie przechodzisz przez START i nie otrzymujesz 200 zł.","Fundusz wakacyjny dojrzewa. Otrzymujesz 100 zł.","Zwrot podatku dochodowego. Otrzymujesz 20 zł.","Masz urodziny. Otrzymujesz 10 zł od każdego gracza.","Polisa ubezpieczeniowa dojrzewa. Otrzymujesz 100 zł.","Opłata szpitalna. Zapłać 100 zł.","Czesne. Zapłać 50 zł.","Otrzymujesz 25 zł za konsultację.","Zdobywasz drugą nagrodę w konkursie piękności. Otrzymujesz 10 zł.","Otrzymujesz spadek w wysokości 100 zł.","Opłata za remont ulic: zapłać 40 zł za każdy dom i 115 zł za każdy hotel."],
  },
  {
    0: 'START', 1: 'Gdańsk', 2: 'Kasa', 3: 'Szcz.', 4: 'Pod. doch.',
    5: 'Dw.Płn', 6: 'Bydg.', 7: 'Szansa', 8: 'Toruń', 9: 'Olszt.',
    10: 'Więz.', 11: 'Pozn.', 12: 'Elekt.', 13: 'Łódź', 14: 'Lublin',
    15: 'Dw.Zach', 16: 'Wroc.', 17: 'Kasa', 18: 'Katow.', 19: 'Opole',
    20: 'Park.', 21: 'Krak.', 22: 'Szansa', 23: 'Rzesz.', 24: 'Kielce',
    25: 'Dw.Płd', 26: 'Biał.', 27: 'Gdynia', 28: 'Wod.', 29: 'Częst.',
    30: 'Idź więz', 31: 'Warsz.', 32: 'Gorzów', 33: 'Kasa', 34: 'Ziel.G',
    35: 'Dw.Wsch', 36: 'Szansa', 37: 'Zakop.', 38: 'Pod. luks.', 39: 'Sopot',
  },
)
