# Adding frames and Modules

The UI scales to any number of frames (Rigs) and Modules. The Collection grid,
the deck-editor pool, the frame picker, the frame browser and the Shop's frame
offers all read from the same tables, with search and filters. Adding content
means adding rows, not screens.

## A new neutral Module

1. Add a row to `MODULES` in `src/engine/content.ts` with `rig: null`. Set
   `copyCap` to 2, or to 1 for a high-impact tempo card.
2. If it needs a new effect, add the id to `RevealEffect` or `OngoingEffect`
   in `src/engine/types.ts`. Then implement it in `resolve.ts` (On-Reveal) or
   `power.ts` (Ongoing). Give every new event a `detail` sentence so the
   battle feed explains it.
3. Optional: add art at `src/app/assets/cards/<id>.webp` (3:4, at least
   600×800). It is picked up automatically. Without art the card shows its glyph.
4. Optional: set `edition: 'legendary'` or `edition: 'special'` for a rare card.
   Only those cards and Chain-Fuses get the rainbow holographic shine and an
   edition badge; regular Modules stay plain.
5. Optional: add a strategy tip in `src/app/tips.ts` and a `counterTag`. Both
   appear on the back of the card in the inspector.
6. Run `npm test` (the schema test validates every row) and `npm run balance`.

The Collection filters by cost, type (On-Reveal, Ongoing, Vanilla, Fuse
piece), frame and text search. A new Module therefore shows up in the right
filters with no extra work.

## A new Chain-Fuse

Add a row to `FUSES` in `content.ts` with three piece ids. Mark those pieces
`fusePiece: true`. The battle cinematic, the feed and the card inspector all
read `fuseDef(id)`.

## A new frame (Rig)

1. Add the id to `RigId` in `src/engine/types.ts` and a row to `RIGS`. The
   row holds the name, style, hand size, passive and ratings.
2. Implement its passive in `src/engine/passives.ts`, and add a
   seat-symmetric test in `passives.test.ts`.
3. Add its signature Modules to `MODULES` with `rig: '<id>'`, and a
   starter deck.
4. Add `RIG_INFO[<id>]` in `src/app/rigInfo.ts`: title, `move` (used in
   the dossier), tips (rotated on the Play tab), lore and
   signature action.
5. Add bot art in `src/app/Bot.tsx` (poses: hero, stand, win, loss).
6. To make it earnable, add a `category: 'rig'` item with `rig: '<id>'` to
   `CATALOG` in `src/app/shop.ts`. It then appears as a Shop frame offer and
   under the Frames chip. A frame with no catalog item is free for everyone.
   Premium skins use slot `skin:<id>`, which is typed automatically.

Free paints (`src/app/paints.ts`) work on every frame with no extra art.
