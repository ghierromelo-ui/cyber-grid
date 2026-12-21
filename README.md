# Cyber-Grid: Phase 1 browser MVP

A 5-turn, simultaneous-turn tactical card battler on a shared 3x3 grid, played against an AI bot.

```
npm install
npm run dev      # play locally
npm test         # engine rules tests (Vitest)
npm run sim -- 400   # headless AI-vs-AI balance report
npm run build    # static build in dist/ (Capacitor-ready: relative base path)
```

## Layout
- `src/engine/`: pure, deterministic rules engine (no DOM, seeded RNG). Phase 2's server imports this unchanged.
  - `content.ts`: Appendix A data (rigs, modules, fuses)
  - `power.ts`: derived power (base + permanent mods + live ongoing auras + rig passive)
  - `resolve.ts`: `resolveTurn(state, plays)` returns `{ state, events }`. The UI replays the events as animation frames.
  - `match.ts`: setup, validation, Overclock (doubling cube) and Disconnect
  - `ai.ts`: sampling planner bot plus Overclock accept/raise logic
- `src/engine/tutorial.ts`: scripted tutorial (fixed decks + rival plays, verified by a test)
- `src/app/`: React UI
  - `profile.ts`: Rig-Link profile, saved privately per signed-in Claude user (`data/users/<id>/profile`), or in localStorage for guests
  - `Hub.tsx`: onboarding plus Home, Decks, Library, Guide and Profile tabs
  - `Bot.tsx`: animated bot with 8 moods
  - `Match.tsx`: match screen with bot dock, tutorial coach, deck viewer and in-match help
- `scripts/sim.ts`: balance simulator

## Rule decisions (agreed defaults)
Power ≤0 after On-Reveal/Fuse destroys a unit, unless it is protected; ongoing debuffs never destroy. Opening hand is 4, then draw 1 per turn. Unspent Bandwidth does not carry over; only refunds and Overclock-Mod do. Laser-Turret hits tile 10−n. Overclock follows doubling-cube rules (at most 4x). Turns have a 30 s timer. On-Reveals resolve cheapest first, then lowest tile. Overdrive gives +1 once per Module. Fuse pieces can be in any order. A Power tie goes to whoever holds more tiles.
