// ─── SALVAGE-04 data export (schemas/salvage_modules.json) ───────────────────
import { FUSES, MODULES, RIGS } from './content';
import { FLUSH_COST, HOT_SWAP_POOL, MAX_SCRAP_CHARGES, MAX_TURNS, UNINSTALL_COST } from './types';

export function salvageExport() {
  const rig = RIGS.salvage;
  return {
    $comment: 'Generated from src/engine/content.ts by npm run salvage-json. Do not edit by hand.',
    rig: { id: rig.id, name: rig.name, baseBandwidth: rig.baseBandwidth, handLimit: rig.handLimit, openingHand: rig.openingHand,
      passiveName: rig.passiveName, passiveText: rig.passiveText, unlock: { currency: 'cred', price: 600 } },
    universalRules: {
      maxTurns: MAX_TURNS,
      flush: { freePerMatch: 1, cost: FLUSH_COST, maxPerTurn: 1, effect: 'Card to the bottom of the deck, then draw the top card. DEAD-SECTOR is deleted and always costs 1.' },
      uninstall: { cost: UNINSTALL_COST, effect: 'Friendly Module to the scrap heap; the tile is free for that turn\'s plays.', blockedBy: ['stasis', 'firewall-wall', 'chain-fuse'] },
      maxScrapCharges: MAX_SCRAP_CHARGES,
      bonusBandwidthCapPerTurn: 1,
      hotSwapPool: [...HOT_SWAP_POOL],
    },
    modules: MODULES.filter((m) => m.rig === 'salvage' || m.token).map((m) => ({ id: m.id, name: m.name, cost: m.cost, power: m.power, tags: m.tags,
      ...(m.onReveal ? { onReveal: m.onReveal } : {}), ...(m.ongoing ? { ongoing: m.ongoing } : {}), ...(m.token ? { token: true } : {}), fusePiece: m.fusePiece, text: m.text })),
    fuse: FUSES.filter((f) => f.rig === 'salvage').map((f) => ({ id: f.id, name: f.name, pieces: f.pieces, power: f.power, onFuse: f.onFuse, maxPerMatch: 1, damage: '4 + 2 x Scrap Charges, at most 10', text: f.text }))[0],
  };
}
