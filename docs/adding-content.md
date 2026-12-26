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

## Shop items

Add an entry to `CATALOG` in `src/app/shop.ts`. Shop items cost Cred; weekly
event exclusives have `price: null`, `source: 'event'` and the event id. Give
each item a `rarity` (common, rare, epic, legendary): it sets the card trim in
the Shop. Three items a day are on a daily deal (`dailyDeals`, 30% off), picked
from the date so every player sees the same deals.

Rules, enforced by `src/app/progression.test.ts`:

- There are no real-money prices: a price is `{ cred }` and nothing else.
- Cred, Clock-Shards, Sync-Bits, Flux-Dust and Kernel Level are never sold.
- Nothing sold changes Power, Bandwidth, cards or match rules, and nothing is random.

## Pulse Ladder rank rewards

`src/app/rankRewards.ts` lists what each rank pays (`rankRewards`). Every rank
from 2 to 100 pays once per season, the first time it is reached; tier starts
unlock a title (`TIER_TITLES`). Players claim them on the ladder road, which
opens on its own after a rank-up.

## Fork frames

A Fork frame unlocks an extra finish in the Fork menu of every Prime Module.
Add the finish to `FORK_FINISHES` in `src/app/kernel.ts` with `item` set to the
Shop item id, add a `fork-<id>` item to `CATALOG` (category `foil`, no slot),
and add a `.fk-<id>` CSS filter in `styles.css`.

## Firewall Breach twists

Rule twists live in `TWISTS` in `src/app/modes.ts`. Each is a `MatchRules`
object (`overclock`, `finalDouble`, `handBonus`, `bandwidthBonus`). Node 1
always uses the first twist (standard rules); the others rotate weekly.

## Rig Mastery tracks (adding AEGIS-09 or CHRONO-07)

Tracks are data, not code. To add one:

1. Add rewards to `src/app/data/rewards_registry.json`. Each reward has an
   `id`, a `type` (one of the 13 reward types), a `name`, a `desc` and a list of
   `grants`:
   - `{ "kind": "currency", "currency": "syncBits" | "fluxDust" | "forkReroll", "amount": n }`
   - `{ "kind": "unlock", "id": "title.…" | "emote.…" | "badge.…" | "paint.…" | "hitfx.…" | "stinger.…" | "fork.…" | "trim.…" | "feature.boot-log.<rig>" }`
   - `{ "kind": "slot", "amount": n }` (extra deck slots)
   - `{ "kind": "godFork", "finish": "…", "flare": "…", "cards": ["…"] }` (the player picks the card)
2. Add a track to `tracks` in `src/app/data/rig_mastery_config.json`, with
   `rigId` set to the Rig's name (`"AEGIS-09"`), its XP weights, surges (passive
   keys, Overclocked-turn tags, collection tags) and 30 `levels`.
   `xpRequired` is cumulative; `isClaimable: false` would grant the level automatically; the shipped track keeps every level manual, so players claim each reward themselves.
3. Give new unlock ids a look: titles, badges, emotes and battle toggles in
   `src/app/cosmetics.ts`; Rig paints (shaders, chassis palettes, master
   chassis with an `aura`) in `src/app/paints.ts` with `unlock` and `rigs`; Fork
   finishes in `FORK_FINISHES` with `unlock`.

`src/app/mastery.test.ts` validates both files against
`schemas/rig-mastery.schema.json` and `schemas/rewards-registry.schema.json`
and checks that every `rewardId` exists with a matching type.


## Rewards Registry and cosmetic assets

Every Mastery reward lives in `src/app/data/rewards_registry.json` (schema:
`schemas/rewards-registry.schema.json`). Each entry has `id`, `name`,
`category`, `rigRestriction` (a Rig name or `null`), `assetRef`, `isAnimated`,
`rarity`, `equipSlot`, `desc` and `grants`.

`assetRef` says where the reward's look comes from:

| Prefix | Points at |
|---|---|
| `asset:cosmetics/<path>` | A file under `src/app/assets/cosmetics/` (SVG, PNG or JSON config) |
| `css:<class>` | A class in `styles.css` (titles, Fork finishes) |
| `sfx:<cue>` | An audio cue in `audio.ts` |
| `currency:<field>` | A wallet field on the profile |

A test fails if any `assetRef` doesn't resolve.

Assets by slot:

- **Emotes:** `emotes/pack-N.json` lists the stickers. Each is an SVG; animated
  ones carry their own CSS animation inside the SVG.
- **Badges and crests:** `badges/*.svg` and `crests/*.svg`, registered in
  `BADGES` / `CRESTS` in `cosmetics.ts`.
- **Palettes:** `palettes/*.json` hold per-pixel HSL rules that `remap.ts`
  applies to the Rig art on a canvas. The first matching rule wins. Tune them
  with real colours from the art; skin and the visor share hues with gold and
  orange, so keep rules away from those ranges.
- **Visor shaders:** `visor/<id>.json` plus one alpha mask PNG per pose. A mask
  is the same size and placement as the pose's art, with only the visor pixels
  set.
- **Master chassis:** `rigs/<id>.json` names the palette, wing and plume
  settings, and the finisher.
- **Hit VFX:** `particles/<id>.json` gives the cards that trigger it and the
  emitter (sparks, arcs, life, speed, gravity, colours).
- **Board trim:** `trims/<id>.svg`, drawn over the board with
  `preserveAspectRatio="none"`.

Wallet fields on the profile: `syncBitsUniversal`, `fluxDust`,
`forkRerollCoins`, `customModuleSlots` (look-preset capacity, default 1).
Equipped items live in `wear` (with per-Rig `wear.rig[rig].visor` / `.master`)
and look presets in `lookPresets`. `migrateProfile` upgrades older saves.
