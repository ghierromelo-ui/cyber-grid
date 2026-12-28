# Cyber-Grid: notes for Claude

## Patch notes with every release
Every change that players can notice (new frames or cards, balance changes, features, fixes, website changes)
ships with a Dev Updates entry in `src/site/updates.ts`, in the same commit.

- Add the new entry at the **top** of `UPDATES` (newest first).
- Bump the version: new frame or big feature = minor (1.7.x → 1.8.0); fixes, small features, balance-only = patch (1.8.0 → 1.8.1).
  Several changes on the same day can go into one entry.
- `date` is the release day (YYYY-MM-DD), `tags` from: New frame, Balance, Feature, Patch, Website.
- Set `rig` when the update is about one frame, and `image` to a banner or still in `public/media`.
- Put balance changes in a `balance` list (card, before, after, buff / nerf / change) with the frame's `rig`,
  so they show on that frame's page too.
- Plain, short player-facing wording. No internal names, no file paths.
- Purely internal changes (tests, refactors, tooling) need no entry.
