# Board edition content decisions

This document records the content decisions for Stage 26 (#77). It is the source of truth when extracting the USA board and adding the Europe and Poland edition data.

## Shared economic model

- **USA** remains the existing classic board. Its 40 spaces, purchase prices, rent schedules, railroad and utility rules, building costs, mortgage calculations, taxes, starting cash, GO salary, bail and card effects/amounts must remain unchanged.
- **Europe** and **Poland** initially reuse the classic Monopoly economic structure by board position: purchase prices, street rents (base through hotel), railroad rents, utility multipliers, house costs, mortgage policy, starting cash, GO salary, bail, taxes and monetary card effects match USA.
- The model remains capable of independent future edition overrides. A new edition may provide custom price/rent/building/mortgage schedules and its own economy/decks without changing shared game rules. Shared classic pricing is an explicit opt-in, not an assumption inferred from the edition name.
- Europe uses **€** and Poland uses **zł**. Currency formatting is edition data; the Polish zł symbol follows the amount. UI locale formatting remains the responsibility of the shared currency formatter.

## Board naming and colour groups

Each edition has 22 unique purchasable street names in the standard eight Monopoly colour groups. The group sizes follow the classic board: 2, 3, 3, 3, 3, 3, 3, 2. Railroads, utilities, taxes, cards and corners retain their corresponding classic board positions and roles.

### USA

Keep every current space name, board position, colour group, price and tax exactly as it is today. This is the default edition and the regression baseline.

### Europe

Use these European city names, in classic colour-group order:

| Colour group | Places |
| --- | --- |
| Brown | Dublin, Edinburgh |
| Light blue | Amsterdam, Rotterdam, Brussels |
| Pink | Paris, Lyon, Marseille |
| Orange | Berlin, Hamburg, Munich |
| Red | Rome, Milan, Venice |
| Yellow | Madrid, Barcelona, Lisbon |
| Green | Vienna, Prague, Budapest |
| Dark blue | London, Zurich |

Currency: **€**.

### Poland

Use these Polish place names, in classic colour-group order:

| Colour group | Places |
| --- | --- |
| Brown | Gdańsk, Szczecin |
| Light blue | Bydgoszcz, Toruń, Olsztyn |
| Pink | Poznań, Łódź, Lublin |
| Orange | Wrocław, Katowice, Opole |
| Red | Kraków, Rzeszów, Kielce |
| Yellow | Białystok, Gdynia, Częstochowa |
| Green | Warszawa, Gorzów Wielkopolski, Zielona Góra |
| Dark blue | Zakopane, Sopot |

Currency: **zł**.

## Relationship to Stage 25 (internationalized interface)

- Board-space names and card text are edition content, not interface strings.
- The Poland edition always displays Polish board-space and card names, even when the interface language is English or Spanish.
- The USA edition retains its existing English names and card text. Europe uses its edition-native European place names and card wording.
- Buttons, setup labels, validation, status messages, dialogs, game log phrasing and other interface messages continue to use the Stage 25 EN/PL/ES dictionaries. Do not translate or mutate edition data when the interface language changes.
- Card effects refer to stable space IDs. Any card text that mentions a place is authored using that edition's native name; it must not resolve a place by matching a display string.

## Stable identity and ordering

- The standard 40-space clockwise layout and role of each position are retained in all three editions.
- Space IDs are stable machine identifiers (for example, go, property-brown-1, chance-1, railroad-1, income-tax); they are not derived from localized display names.
- Colour-group membership and card movement targets use those IDs. Display names may be changed independently without affecting saved state or game rules.