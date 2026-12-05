# Issue 138: player token visibility audit

## Scope and source review

Reviewed issue #138, its visual-review comment, and the current implementation on
`fix/issue-138-player-token-visibility` (based on `main`). The implementation
is in `src/components/Space.tsx`, `src/components/Board.tsx`, and
`src/index.css`.

## Current rendering

- `Board.tsx` computes each space's board-grid cell and side, then renders a
  `Space` for that cell. Player positions are grouped into each space and passed
  as the `tokens` prop; the active and moving player IDs are passed separately.
- `Space.tsx` renders property/railroad/utility ownership and development
  indicators in `.space__indicators`, space content in
  `.space__content`, and player tokens in `.space__tokens`.
- Each player token is currently a numbered circle whose inline background is
  the player's colour. The active token receives `.is-active`; a moving token
  receives `.token--moving`. Computer tokens render a robot emoji followed by
  the localized text label (including “Komputer”), increasing the token's
  footprint.
- Ownership is currently represented by the first letter of the owner's name
  in a tiny circle. It is not a stable player identity marker and can be
  difficult to distinguish from other UI.

## CSS and layout findings

- Token rules are duplicated: an early `.space__tokens` / `.token` block
  around lines 443–469, a later block around lines 796–824, and another
  `.token` identity rule around lines 1680–1703. Later declarations override
  earlier sizing, layout, and typography.
- The first token sizing rule uses `2.2cqw` with a 10px minimum; the later
  rule still uses a 10px minimum. Neither guarantees the required 20px at
  default board zoom.
- The token container is absolutely positioned at the bottom of the space,
  with flex wrapping and centering. It does not reserve a dedicated 2×2 area,
  so several tokens can crowd/overlap space content and each other.
- Space content is positioned above the token layer (`z-index: 1` versus
  token layer `z-index: 3`). Content has percentage padding, but there is no
  explicit layout contract ensuring tokens stay clear of both the name and
  price across orientations and space types.
- Ownership markers are positioned at the top edge of the space with
  `z-index: 3`; their 9px / 1.15cqw sizing (later overridden to 8px minimum
  and 1.4cqw) and 5–8px text are too small for phone readability. They can
  overlap the name because the name/content area does not reserve their space.
- Corner spaces (including Jail / Just Visiting) use the shared
  `.space--corner` layout. There is no dedicated token-positioning treatment
  for Jail versus Just Visiting at present.

## Board zoom and scaling

- `Board.tsx` maintains a `ZoomState` with scale and x/y offsets. Zoom is
  clamped from 1× to 3× in 0.25× steps; controls, keyboard shortcuts, double
  tap, pinch and drag update this state.
- The board element receives
  `translate(x, y) scale(scale)`; the viewport clips the transformed board.
  Tokens rendered inside a space therefore scale with the board automatically.
- The board is sized responsively up to 900px and uses container-query units
  (`cqw`) for many space dimensions. A token's final physical size depends on
  both the board container width and the current zoom multiplier.

## Issue comment / additional ownership requirement

The issue comment reports that the A/B/C ownership letters are tiny, appear in
the top-left corner, and overlap names such as St. James Place and Virginia
Avenue. This stage must therefore update ownership markers as well as player
tokens: show the owner's colour together with the same distinct token shape
and/or player number, make the identity readable at 390px, and keep it clear
of both the space name and price. Space-name text overflow itself remains
tracked separately in issue #143 and is not part of this stage.

## Implementation implications

1. Consolidate token styles into one authoritative CSS section; avoid later
   overrides and keep panel token sizing scoped separately if needed.
2. Use a minimum 20px token at 100% zoom, with zoom inherited from the board,
   plus white outline, subtle shadow, and verified 3:1 non-text contrast.
3. Give every player a non-colour identity (shape/icon and/or clear number),
   replace the computer text with a compact robot badge, and expose a useful
   accessible name.
4. Reserve a dedicated 2×2 token area for up to four players, away from names
   and prices; treat Jail and Just Visiting corners deliberately.
5. Give the active token a distinct ring, animate it only when reduced motion
   is not requested, and preserve the existing movement animation semantics.
6. Replace tiny owner initials with a readable owner marker combining player
   colour and token identity, placed without covering the name or price.
7. Add visual and accessibility coverage at 390px and 1280px, including all
   colour groups, multiple players on one space, computer players, and reduced
   motion.

## Final layout

Spaces are only 30–55 px wide at the default zoom, so a 2×2 cluster of 20 px tokens cannot sit inside a
space without covering its name or price. The token cluster is therefore positioned just outside the
space's inner edge, on a track along the board centre (corners use the inner diagonal), and the board
centre keeps a matching padding so its content stays clear. Ownership and building markers sit on the
22% inner strip (the colour band; owned railroads and utilities reserve the same strip) and show the
owner number on the owner's colour.
