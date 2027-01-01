// ─── Daily and weekly missions, and weekly events ────────────────────────────
// Ten dailies, eight weeklies, a weekly event and a featured Rig event, picked
// deterministically from the date so every player sees the same set. Dailies and
// weeklies never require a locked Rig; featured-event tiers can, as a goal to
// unlock it. Events rotate each Monday; their tiers grant cosmetics that cannot
// be bought.
import { MODULES, PRESETS, type RigId } from '../engine';
import type { MatchSummary, RewardMode } from './economy';

export type Metric = 'finished' | 'wins' | 'fuses' | 'stasis' | 'detonations' | 'ocWins' | 'offMetaWins' | 'rewinds'
  | 'ladderWins' | 'breachWins' | 'bigWins' | 'power' | 'highScore' | 'strikerWins' | 'aegisWins' | 'chronoWins' | 'salvageWins' | 'zenithWins' | 'torchWins' | 'loboWins' | 'cruxWins'
  // Added with the content update: cycling, Rig mechanics, specific Modules and Chain-Fuses, rivals, mastery.
  | 'flushes' | 'uninstalls' | 'chargeSpent' | 'scrapUsed' | 'ignites' | 'iaiStrikes' | 'kineticSpent'
  | 'rigPlays' | 'cardPlays' | 'fuseHits' | 'beatRig' | 'rigFinished' | 'masteryXp' | 'dailiesClaimed'
  // Mode missions: finish or win in one Battle Hub mode (the mission's `mode`).
  | 'modeFinished' | 'modeWins';
export interface MissionDef {
  id: string; text: string; metric: Metric; goal: number; reward: number;
  /** Only offered (dailies, weeklies) or only completable (event tiers) once this Rig is unlocked. */
  needsRig?: RigId;
  /** Event tiers: exclusive item granted on claim. */
  item?: string;
  /** Metric parameters: the Rig ('rigPlays', 'rigFinished', 'masteryXp'), Module ('cardPlays'), Chain-Fuse ('fuseHits'), Rival Rig ('beatRig'). */
  rig?: RigId; card?: string; fuse?: string; vs?: RigId;
  /** Mode missions: the Battle Hub mode it counts in (shown with a Play button that opens that mode). */
  mode?: RewardMode;
}

const D = (id: string, text: string, metric: Metric, goal: number, reward: number, more: Partial<MissionDef> = {}): MissionDef =>
  ({ id: `d-${id}`, text, metric, goal, reward, ...more });
const W = (id: string, text: string, metric: Metric, goal: number, reward: number, more: Partial<MissionDef> = {}): MissionDef =>
  ({ id: `w-${id}`, text, metric, goal, reward, ...more });

/** Ten a day are drawn from this pool. Rewards are smaller than before: there are more of them. */
export const DAILY: MissionDef[] = [
  D('play3', 'Finish 3 matches', 'finished', 3, 35),
  D('play5', 'Finish 5 matches', 'finished', 5, 50),
  D('win1', 'Win a match', 'wins', 1, 30),
  D('win2', 'Win 2 matches', 'wins', 2, 45),
  D('win4', 'Win 4 matches', 'wins', 4, 70),
  D('fuse1', 'Land a Chain-Fuse', 'fuses', 1, 40),
  D('fuse2', 'Land 2 Chain-Fuses', 'fuses', 2, 60),
  D('oc', 'Win a match after an accepted Overclock', 'ocWins', 1, 50),
  D('power', 'Score 80 total Grid Power', 'power', 80, 35),
  D('power150', 'Score 150 total Grid Power', 'power', 150, 55),
  D('high', 'Finish a match with 30+ Grid Power', 'highScore', 1, 40),
  D('big', 'Win a match by 10 Power or more', 'bigWins', 1, 50),
  D('flush2', 'FLUSH 2 cards', 'flushes', 2, 30),
  D('flush4', 'FLUSH 4 cards', 'flushes', 4, 45),
  D('uninst1', 'UNINSTALL one of your Modules', 'uninstalls', 1, 30),
  D('uninst3', 'UNINSTALL 3 of your Modules', 'uninstalls', 3, 50),
  D('vs-zenith', 'Beat a ZENITH-05 rival', 'beatRig', 1, 45, { vs: 'zenith' }),
  D('vs-salvage', 'Beat a SALVAGE-04 rival', 'beatRig', 1, 45, { vs: 'salvage' }),
  D('vs-chrono', 'Beat a CHRONO-07 rival', 'beatRig', 1, 40, { vs: 'chrono' }),
  D('vs-aegis', 'Beat an AEGIS-09 rival', 'beatRig', 1, 35, { vs: 'aegis' }),
  D('vs-striker', 'Beat a STRIKER-01 rival', 'beatRig', 1, 35, { vs: 'striker' }),
  D('striker', 'Win a match with STRIKER-01', 'strikerWins', 1, 40),
  D('aegis', 'Win a match with AEGIS-09', 'aegisWins', 1, 40),
  D('blades', 'Play 5 STRIKER-01 Modules', 'rigPlays', 5, 35, { rig: 'striker' }),
  D('omni', 'Land OMNI-BLADE', 'fuseHits', 1, 50, { fuse: 'omni-blade' }),
  D('mxp', 'Earn 250 STRIKER-01 Mastery XP', 'masteryXp', 250, 45, { rig: 'striker' }),
  D('shells', 'Play 5 AEGIS-09 Modules', 'rigPlays', 5, 35, { rig: 'aegis' }),
  D('stasis2', 'Put 2 enemy Modules in Stasis', 'stasis', 2, 45, { needsRig: 'chrono' }),
  D('mine', 'Detonate an Hourglass-Mine', 'detonations', 1, 45, { needsRig: 'chrono' }),
  D('chrono', 'Win a match with CHRONO-07', 'chronoWins', 1, 45, { needsRig: 'chrono' }),
  D('salvage', 'Win a match with SALVAGE-04', 'salvageWins', 1, 50, { needsRig: 'salvage' }),
  D('scrap', 'Spend 3 Scrap Charges with SALVAGE-04', 'scrapUsed', 3, 50, { needsRig: 'salvage' }),
  D('gc', 'Play Garbage-Collect twice', 'cardPlays', 2, 40, { card: 'garbage-collect', needsRig: 'salvage' }),
  D('ghost', 'Play Ghost-Swap', 'cardPlays', 1, 35, { card: 'ghost-swap', needsRig: 'salvage' }),
  D('zenith', 'Win a match with ZENITH-05', 'zenithWins', 1, 50, { needsRig: 'zenith' }),
  D('charge', 'Spend 3 Charges with ZENITH-05', 'chargeSpent', 3, 50, { needsRig: 'zenith' }),
  D('crimson', 'Play Crimson-Beam twice', 'cardPlays', 2, 40, { card: 'crimson-beam', needsRig: 'zenith' }),
  D('overload', 'Play Overload-Burst', 'cardPlays', 1, 40, { card: 'overload-burst', needsRig: 'zenith' }),
  D('vs-torch', 'Beat a TORCH-23 rival', 'beatRig', 1, 45, { vs: 'torch' }),
  D('torch', 'Win a match with TORCH-23', 'torchWins', 1, 50, { needsRig: 'torch' }),
  D('ignite', 'Set 4 tiles on fire with TORCH-23', 'ignites', 4, 50, { needsRig: 'torch' }),
  D('flare', 'Play Flare-Knuckle twice', 'cardPlays', 2, 40, { card: 'flare-knuckle', needsRig: 'torch' }),
  D('vs-lobo', 'Beat a LOBO-13 rival', 'beatRig', 1, 45, { vs: 'lobo' }),
  D('lobo', 'Win a match with LOBO-13', 'loboWins', 1, 50, { needsRig: 'lobo' }),
  D('iai', 'Land 2 Iai-Sheath strikes with LOBO-13', 'iaiStrikes', 2, 50, { needsRig: 'lobo' }),
  D('crossfang', 'Play Cross-Fang twice', 'cardPlays', 2, 40, { card: 'cross-fang', needsRig: 'lobo' }),
  D('vs-crux', 'Beat a CRUX-08 rival', 'beatRig', 1, 45, { vs: 'crux' }),
  D('crux', 'Win a match with CRUX-08', 'cruxWins', 1, 50, { needsRig: 'crux' }),
  D('kinetic', 'Spend 3 Kinetic with CRUX-08', 'kineticSpent', 3, 50, { needsRig: 'crux' }),
  D('scarplate', 'Play Scar-Plate twice', 'cardPlays', 2, 40, { card: 'scar-plate', needsRig: 'crux' }),
];
/** Weeklies are sized for a week of ten dailies: bigger goals, bigger rewards. */
export const WEEKLY: MissionDef[] = [
  W('dailies20', 'Claim 20 daily missions', 'dailiesClaimed', 20, 250),
  W('dailies40', 'Claim 40 daily missions', 'dailiesClaimed', 40, 400),
  W('play15', 'Finish 15 matches', 'finished', 15, 180),
  W('play30', 'Finish 30 matches', 'finished', 30, 320),
  W('win10', 'Win 10 matches', 'wins', 10, 220),
  W('win20', 'Win 20 matches', 'wins', 20, 380),
  W('fuse6', 'Land 6 Chain-Fuses', 'fuses', 6, 220),
  W('offmeta', 'Win with an off-meta deck (4+ neutral Modules no recommended deck uses)', 'offMetaWins', 1, 150),
  W('power', 'Score 800 total Grid Power', 'power', 800, 220),
  W('big3', 'Win 3 matches by 10 Power or more', 'bigWins', 3, 200),
  W('oc3', 'Win 3 matches after an accepted Overclock', 'ocWins', 3, 220),
  W('flush12', 'FLUSH 12 cards', 'flushes', 12, 180),
  W('uninst8', 'UNINSTALL 8 of your Modules', 'uninstalls', 8, 200),
  W('vs-new', 'Beat 3 ZENITH-05 rivals', 'beatRig', 3, 200, { vs: 'zenith' }),
  W('vs-salv', 'Beat 3 SALVAGE-04 rivals', 'beatRig', 3, 200, { vs: 'salvage' }),
  W('striker', 'Win 5 matches with STRIKER-01', 'strikerWins', 5, 200),
  W('aegis', 'Win 5 matches with AEGIS-09', 'aegisWins', 5, 200),
  W('mxp', 'Earn 1500 STRIKER-01 Mastery XP', 'masteryXp', 1500, 250, { rig: 'striker' }),
  W('omni2', 'Land OMNI-BLADE twice', 'fuseHits', 2, 220, { fuse: 'omni-blade' }),
  W('rewind', 'Trigger CHRONO-07\'s Temporal Buffer rewind', 'rewinds', 1, 150, { needsRig: 'chrono' }),
  W('stasis', 'Put 8 enemy Modules in Stasis', 'stasis', 8, 180, { needsRig: 'chrono' }),
  W('salvage', 'Win 5 matches with SALVAGE-04', 'salvageWins', 5, 240, { needsRig: 'salvage' }),
  W('zerowaste', 'Land ZERO-WASTE', 'fuseHits', 1, 240, { fuse: 'zero-waste', needsRig: 'salvage' }),
  W('zenith', 'Win 5 matches with ZENITH-05', 'zenithWins', 5, 240, { needsRig: 'zenith' }),
  W('zray', 'Land ZENITH-RAY', 'fuseHits', 1, 240, { fuse: 'zenith-ray', needsRig: 'zenith' }),
  W('charge12', 'Spend 12 Charges with ZENITH-05', 'chargeSpent', 12, 220, { needsRig: 'zenith' }),
  W('vs-torch', 'Beat 3 TORCH-23 rivals', 'beatRig', 3, 200, { vs: 'torch' }),
  W('torch', 'Win 5 matches with TORCH-23', 'torchWins', 5, 240, { needsRig: 'torch' }),
  W('supernova', 'Land SUPERNOVA-DRIVE', 'fuseHits', 1, 240, { fuse: 'supernova-drive', needsRig: 'torch' }),
  W('ignite16', 'Set 16 tiles on fire with TORCH-23', 'ignites', 16, 220, { needsRig: 'torch' }),
  W('vs-lobo', 'Beat 3 LOBO-13 rivals', 'beatRig', 3, 200, { vs: 'lobo' }),
  W('lobo', 'Win 5 matches with LOBO-13', 'loboWins', 5, 240, { needsRig: 'lobo' }),
  W('phantom', 'Land PHANTOM-WOLF', 'fuseHits', 1, 240, { fuse: 'phantom-wolf', needsRig: 'lobo' }),
  W('iai8', 'Land 8 Iai-Sheath strikes with LOBO-13', 'iaiStrikes', 8, 220, { needsRig: 'lobo' }),
  W('vs-crux', 'Beat 3 CRUX-08 rivals', 'beatRig', 3, 200, { vs: 'crux' }),
  W('crux', 'Win 5 matches with CRUX-08', 'cruxWins', 5, 240, { needsRig: 'crux' }),
  W('breaker', 'Land FRACTURE-BREAKER', 'fuseHits', 1, 240, { fuse: 'fracture-breaker', needsRig: 'crux' }),
  W('kinetic12', 'Spend 12 Kinetic with CRUX-08', 'kineticSpent', 12, 220, { needsRig: 'crux' }),
];
/**
 * Mode missions: every day and every week, one per Battle Hub mode (Pulse Ladder, Sandbox Link, Firewall Breach,
 * Port Direct, PvP), on top of the regular dailies and weeklies, so every mode always has something to chase.
 * Port Direct matches count only toward Port Direct missions (custom rules and Rival strength are the player's choice).
 */
const MD = (mode: RewardMode, id: string, text: string, metric: Metric, goal: number, reward: number) => D(`${mode}-${id}`, text, metric, goal, reward, { mode });
const MW = (mode: RewardMode, id: string, text: string, metric: Metric, goal: number, reward: number) => W(`${mode}-${id}`, text, metric, goal, reward, { mode });
export const MODE_DAILY: MissionDef[] = [
  MD('ladder', 'win', 'Win a Pulse Ladder match', 'modeWins', 1, 45),
  MD('ladder', 'play2', 'Finish 2 Pulse Ladder matches', 'modeFinished', 2, 40),
  MD('sandbox', 'play2', 'Finish 2 Sandbox Link matches', 'modeFinished', 2, 35),
  MD('sandbox', 'win', 'Win a Sandbox Link match', 'modeWins', 1, 40),
  MD('breach', 'win', 'Win a Firewall Breach match', 'modeWins', 1, 50),
  MD('breach', 'win2', 'Win 2 Firewall Breach matches', 'modeWins', 2, 70),
  MD('port', 'run', 'Run a Port Direct lobby', 'modeFinished', 1, 30),
  MD('port', 'win', 'Win a Port Direct lobby', 'modeWins', 1, 35),
  MD('pvp', 'play', 'Finish a PvP match', 'modeFinished', 1, 50),
  MD('pvp', 'win', 'Win a PvP match', 'modeWins', 1, 70),
];
export const MODE_WEEKLY: MissionDef[] = [
  MW('ladder', 'win5', 'Win 5 Pulse Ladder matches', 'modeWins', 5, 200),
  MW('ladder', 'play10', 'Finish 10 Pulse Ladder matches', 'modeFinished', 10, 180),
  MW('sandbox', 'play6', 'Finish 6 Sandbox Link matches', 'modeFinished', 6, 150),
  MW('sandbox', 'win4', 'Win 4 Sandbox Link matches', 'modeWins', 4, 170),
  MW('breach', 'win3', 'Win 3 Firewall Breach matches', 'modeWins', 3, 180),
  MW('breach', 'win6', 'Win 6 Firewall Breach matches', 'modeWins', 6, 260),
  MW('port', 'run5', 'Run 5 Port Direct lobbies', 'modeFinished', 5, 120),
  MW('port', 'win3', 'Win 3 Port Direct lobbies', 'modeWins', 3, 130),
  MW('pvp', 'play8', 'Finish 8 PvP matches', 'modeFinished', 8, 300),
  MW('pvp', 'win5', 'Win 5 PvP matches', 'modeWins', 5, 380),
];
/** PvP missions are offered only where PvP can be played (accounts on). */
let pvpOn = false;
export function setPvpAvailable(on: boolean) { pvpOn = on; }
export const pvpAvailable = () => pvpOn;
const MODE_ORDER: RewardMode[] = ['ladder', 'sandbox', 'breach', 'port', 'pvp'];
function onePerMode(pool: MissionDef[], key: string) {
  return MODE_ORDER.filter((m) => m !== 'pvp' || pvpOn).map((mode) => pick(pool.filter((x) => x.mode === mode), 1, key)[0]).filter(Boolean);
}
export const DAILY_COUNT = 10;
export const WEEKLY_COUNT = 8;

export interface EventDef {
  id: string; name: string; blurb: string; tiers: MissionDef[];
  /** 'featured': the big Rig spotlight (runs beside the weekly event). */
  kind?: 'featured' | 'weekly';
  /** Spotlit Rig: its art heads the event, Rivals show up as it more often, and tiers marked needsRig need it unlocked. */
  rig?: RigId;
  /** Mastery XP multiplier for the spotlit Rig while the event runs. */
  masteryBoost?: number;
  /** Banner art to show with the event (a weekly event can borrow a Rig's banner without being that Rig's event). */
  art?: RigId;
  /** Featured events: how many days it runs. */
  days?: number;
}
/** Weekly events rotate each Monday. Tier ids start with 'e-' and reset with the week. */
export const WEEKLY_EVENTS: EventDef[] = [
  { id: 'ev-rift', art: 'chrono', name: 'Time Rift', blurb: 'The grid is unstable this week. Keep playing to seal the rift.', tiers: [
    { id: 'e-rift-1', text: 'Finish 6 matches', metric: 'finished', goal: 6, reward: 60 },
    { id: 'e-rift-2', text: 'Land 3 Chain-Fuses', metric: 'fuses', goal: 3, reward: 100, item: 'back-rift' },
    { id: 'e-rift-3', text: 'Win 8 matches', metric: 'wins', goal: 8, reward: 150 },
    { id: 'e-rift-4', text: 'Win 3 Overclocked matches', metric: 'ocWins', goal: 3, reward: 150, item: 'banner-rift' },
  ] },
  { id: 'ev-redline', name: 'Redline Rally', blurb: 'Overclock pays double glory. Push the stakes.', tiers: [
    { id: 'e-red-1', text: 'Finish 6 matches', metric: 'finished', goal: 6, reward: 60 },
    { id: 'e-red-2', text: 'Win 5 matches', metric: 'wins', goal: 5, reward: 100 },
    { id: 'e-red-3', text: 'Win 2 Overclocked matches', metric: 'ocWins', goal: 2, reward: 120, item: 'emblem-gear' },
    { id: 'e-red-4', text: 'Win 3 matches by 10 Power or more', metric: 'bigWins', goal: 3, reward: 150 },
  ] },
  { id: 'ev-masters', name: 'Grid Masters', blurb: 'Show off your deckbuilding. Creativity is rewarded.', tiers: [
    { id: 'e-mas-1', text: 'Win 3 matches', metric: 'wins', goal: 3, reward: 60 },
    { id: 'e-mas-2', text: 'Land 3 Chain-Fuses', metric: 'fuses', goal: 3, reward: 100 },
    { id: 'e-mas-3', text: 'Win with an off-meta deck', metric: 'offMetaWins', goal: 1, reward: 120, item: 'board-nebula' },
    { id: 'e-mas-4', text: 'Score 600 total Grid Power', metric: 'power', goal: 600, reward: 150 },
  ] },
  { id: 'ev-recycle', name: 'Recycle Rush', blurb: 'Nothing goes to waste. FLUSH and UNINSTALL your way to the top.', tiers: [
    { id: 'e-rec-1', text: 'FLUSH 5 cards', metric: 'flushes', goal: 5, reward: 60 },
    { id: 'e-rec-2', text: 'UNINSTALL 4 of your Modules', metric: 'uninstalls', goal: 4, reward: 100 },
    { id: 'e-rec-3', text: 'Win 5 matches', metric: 'wins', goal: 5, reward: 120, item: 'emblem-recycle' },
    { id: 'e-rec-4', text: 'FLUSH 15 cards', metric: 'flushes', goal: 15, reward: 150, item: 'back-junkyard' },
  ] },
  { id: 'ev-voltage', name: 'High Voltage', blurb: 'Big numbers only. Light up the grid.', tiers: [
    { id: 'e-volt-1', text: 'Finish a match with 30+ Grid Power', metric: 'highScore', goal: 1, reward: 60 },
    { id: 'e-volt-2', text: 'Score 400 total Grid Power', metric: 'power', goal: 400, reward: 100 },
    { id: 'e-volt-3', text: 'Win 3 matches by 10 Power or more', metric: 'bigWins', goal: 3, reward: 120 },
    { id: 'e-volt-4', text: 'Finish 4 matches with 30+ Grid Power', metric: 'highScore', goal: 4, reward: 150, item: 'board-overvolt' },
  ] },
];
/**
 * Featured events: the big Rig spotlights, one a week, running beside the weekly event.
 * Early tiers anyone can finish (and they pay Cred toward the Rig); the last tiers need the Rig
 * itself and grant cosmetics you can only earn here. Tier ids start with 'f-'.
 * They run back to back from FEATURED_START: STRIKER-01 for 7 days (free frame), then ZENITH-05
 * and SALVAGE-04 for 14 days each, so there is time to earn the frame and then finish its tiers.
 * The 35-day cycle lines up with the 5-week Pulse Ladder season.
 */
export const FEATURED_START = new Date(2026, 11, 27); // Sunday 27 December 2026, local midnight
export const FEATURED_EVENTS: EventDef[] = [
  { id: 'fe-striker', kind: 'featured', days: 7, rig: 'striker', masteryBoost: 1.5, name: 'Blade Mastery: STRIKER-01',
    blurb: 'STRIKER-01 earns 1.5x Mastery XP for 7 days. Climb its Mastery track and claim the Blademaster set.', tiers: [
      { id: 'f-str-1', text: 'Finish 3 matches with STRIKER-01', metric: 'rigFinished', rig: 'striker', goal: 3, reward: 80 },
      { id: 'f-str-2', text: 'Earn 600 STRIKER-01 Mastery XP', metric: 'masteryXp', rig: 'striker', goal: 600, reward: 150 },
      { id: 'f-str-3', text: 'Play 20 STRIKER-01 Modules', metric: 'rigPlays', rig: 'striker', goal: 20, reward: 150, item: 'banner-striker-surge' },
      { id: 'f-str-4', text: 'Land OMNI-BLADE', metric: 'fuseHits', fuse: 'omni-blade', goal: 1, reward: 200, item: 'emblem-blademaster' },
      { id: 'f-str-5', text: 'Win 6 matches with STRIKER-01', metric: 'strikerWins', goal: 6, reward: 220, item: 'back-blademaster' },
      { id: 'f-str-6', text: 'Earn 2500 STRIKER-01 Mastery XP', metric: 'masteryXp', rig: 'striker', goal: 2500, reward: 300, item: 'skin-striker-blademaster' },
    ] },
  { id: 'fe-zenith', kind: 'featured', days: 14, rig: 'zenith', name: 'A New Challenger: ZENITH-05',
    blurb: 'The visor-frame artillery has jacked in. Face it, earn Cred toward it, then master its beams.', tiers: [
      { id: 'f-zen-1', text: 'Beat a ZENITH-05 rival', metric: 'beatRig', vs: 'zenith', goal: 1, reward: 80 },
      { id: 'f-zen-2', text: 'Finish 8 matches', metric: 'finished', goal: 8, reward: 150 },
      { id: 'f-zen-3', text: 'Win 6 matches', metric: 'wins', goal: 6, reward: 220 },
      { id: 'f-zen-4', text: 'Win 3 matches with ZENITH-05', metric: 'zenithWins', goal: 3, reward: 150, needsRig: 'zenith', item: 'skin-zenith-overcharge' },
      { id: 'f-zen-5', text: 'Spend 8 Charges with ZENITH-05', metric: 'chargeSpent', goal: 8, reward: 200, needsRig: 'zenith', item: 'emblem-visor' },
      { id: 'f-zen-6', text: 'Land ZENITH-RAY', metric: 'fuseHits', fuse: 'zenith-ray', goal: 1, reward: 150, needsRig: 'zenith' },
      { id: 'f-zen-7', text: 'Win 5 matches with ZENITH-05', metric: 'zenithWins', goal: 5, reward: 250, needsRig: 'zenith', item: 'banner-zenith-burst' },
    ] },
  { id: 'fe-salvage', kind: 'featured', days: 14, rig: 'salvage', name: 'Scrapyard Uprising: SALVAGE-04',
    blurb: 'The recycler rises from the junk heap. Learn to cycle, earn Cred toward it, then make nothing go to waste.', tiers: [
      { id: 'f-sal-1', text: 'Beat a SALVAGE-04 rival', metric: 'beatRig', vs: 'salvage', goal: 1, reward: 80 },
      { id: 'f-sal-2', text: 'FLUSH 6 cards', metric: 'flushes', goal: 6, reward: 150 },
      { id: 'f-sal-3', text: 'UNINSTALL 5 of your Modules', metric: 'uninstalls', goal: 5, reward: 220 },
      { id: 'f-sal-4', text: 'Win 3 matches with SALVAGE-04', metric: 'salvageWins', goal: 3, reward: 150, needsRig: 'salvage', item: 'skin-salvage-railgun' },
      { id: 'f-sal-5', text: 'Spend a full set of 3 Scrap Charges', metric: 'scrapUsed', goal: 3, reward: 200, needsRig: 'salvage', item: 'emblem-scrap' },
      { id: 'f-sal-6', text: 'Land ZERO-WASTE', metric: 'fuseHits', fuse: 'zero-waste', goal: 1, reward: 150, needsRig: 'salvage' },
      { id: 'f-sal-7', text: 'Win 5 matches with SALVAGE-04', metric: 'salvageWins', goal: 5, reward: 250, needsRig: 'salvage', item: 'banner-salvage-rail' },
    ] },
];
export const EVENTS: EventDef[] = [...WEEKLY_EVENTS, ...FEATURED_EVENTS];

const weekNo = (now: Date) => Math.floor(new Date(weekKey(now) + 'T12:00:00Z').getTime() / (7 * 864e5));
const at = <T,>(list: T[], n: number) => list[((n % list.length) + list.length) % list.length];
/** This week's event: rotates in a fixed order, one per week. */
export function activeEvent(now: Date): EventDef { return at(WEEKLY_EVENTS, weekNo(now)); }
/** This week's featured Rig spotlight (ZENITH-05, SALVAGE-04, STRIKER-01 mastery, in turn). */
export function featuredEvent(now: Date): EventDef { return featuredWindow(now).ev; }
export interface FeaturedWindow { ev: EventDef; start: Date; end: Date; /** Changes when the next featured event starts (resets its tiers). */ key: string }
/** The featured event running at `now`, and when it started and ends. */
export function featuredWindow(now: Date): FeaturedWindow {
  const len = (e: EventDef) => e.days ?? 7;
  const cycle = FEATURED_EVENTS.reduce((a, e) => a + len(e), 0);
  const day = (d: Date) => Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - FEATURED_START.getTime()) / 864e5 + 0.5);
  const n = Math.max(0, day(now)), round = Math.floor(n / cycle);
  let into = n % cycle, i = 0;
  while (into >= len(FEATURED_EVENTS[i])) { into -= len(FEATURED_EVENTS[i]); i++; }
  const startDay = n - into;
  const at = (k: number) => new Date(FEATURED_START.getFullYear(), FEATURED_START.getMonth(), FEATURED_START.getDate() + k);
  return { ev: FEATURED_EVENTS[i], start: at(startDay), end: at(startDay + len(FEATURED_EVENTS[i])), key: `${FEATURED_EVENTS[i].id}#${round}` };
}
/** Whole days left in a featured event (1 on its last day). */
export const featuredDaysLeft = (w: FeaturedWindow, now: Date) => Math.max(1, Math.ceil((w.end.getTime() - now.getTime()) / 864e5));
/** Mastery XP multiplier for a Rig right now (1 when no event boosts it). */
export function masteryBoost(now: Date, rig: RigId): number {
  const f = featuredEvent(now);
  return f.rig === rig && f.masteryBoost ? f.masteryBoost : 1;
}
/** Event tiers that need a Rig the player has not unlocked yet. */
export const tierLocked = (m: MissionDef, unlocked: RigId[]) => !!m.needsRig && !unlocked.includes(m.needsRig);

export interface MissionState { day: string; week: string; progress: Record<string, number>; claimed: string[]; /** Featured event window (featuredWindow().key). */ feat?: string }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** The Monday that starts this date's week. */
export function weekKey(d: Date) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return dayKey(m);
}
function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function pick(pool: MissionDef[], n: number, key: string) {
  return pool.map((m) => ({ m, k: hash(key + m.id) })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.m);
}

export function activeMissions(now: Date, unlocked: RigId[]) {
  const ok = (m: MissionDef) => !m.needsRig || unlocked.includes(m.needsRig);
  return {
    daily: [...onePerMode(MODE_DAILY, dayKey(now)), ...pick(DAILY.filter(ok), DAILY_COUNT, dayKey(now))],
    weekly: [...onePerMode(MODE_WEEKLY, weekKey(now)), ...pick(WEEKLY.filter(ok), WEEKLY_COUNT, weekKey(now))],
    event: activeEvent(now), featured: featuredEvent(now),
  };
}

/** Roll the state over to the current day/week (progress of expired missions is dropped). */
export function freshState(s: MissionState | undefined, now: Date): MissionState {
  const day = dayKey(now), week = weekKey(now), fw = featuredWindow(now), feat = fw.key;
  const base: MissionState = s ?? { day, week, progress: {}, claimed: [], feat };
  // Featured tiers live as long as their event window; saves from before windows existed keep the current event's tiers.
  const featKeep = (id: string) => (base.feat ? base.feat === feat : fw.ev.tiers.some((t) => t.id === id));
  const keep = (id: string) => (id.startsWith('d-') ? base.day === day : id.startsWith('f-') ? featKeep(id) : base.week === week);
  return {
    day, week, feat,
    progress: Object.fromEntries(Object.entries(base.progress).filter(([id]) => keep(id))),
    claimed: base.claimed.filter(keep),
  };
}

const gain = (m: Metric, x: MatchSummary): number => {
  switch (m) {
    case 'finished': return x.finished ? 1 : 0;
    case 'wins': return x.won ? 1 : 0;
    case 'fuses': return x.fuses;
    case 'stasis': return x.stasis;
    case 'detonations': return x.detonations;
    case 'ocWins': return x.won && x.overclock >= 2 ? 1 : 0;
    case 'offMetaWins': return x.won && x.offMeta ? 1 : 0;
    case 'rewinds': return x.rewound ? 1 : 0;
    case 'ladderWins': return x.won && x.mode === 'ladder' ? 1 : 0;
    case 'breachWins': return x.won && x.mode === 'breach' ? 1 : 0;
    case 'bigWins': return x.won && (x.margin ?? 0) >= 10 ? 1 : 0;
    case 'power': return x.finished ? Math.max(0, x.power ?? 0) : 0;
    case 'highScore': return x.finished && (x.power ?? 0) >= 30 ? 1 : 0;
    case 'strikerWins': return x.won && x.rig === 'striker' ? 1 : 0;
    case 'aegisWins': return x.won && x.rig === 'aegis' ? 1 : 0;
    case 'chronoWins': return x.won && x.rig === 'chrono' ? 1 : 0;
    case 'salvageWins': return x.won && x.rig === 'salvage' ? 1 : 0;
    case 'zenithWins': return x.won && x.rig === 'zenith' ? 1 : 0;
    case 'torchWins': return x.won && x.rig === 'torch' ? 1 : 0;
    case 'loboWins': return x.won && x.rig === 'lobo' ? 1 : 0;
    case 'cruxWins': return x.won && x.rig === 'crux' ? 1 : 0;
    case 'flushes': return x.flushes ?? 0;
    case 'uninstalls': return x.uninstalls ?? 0;
    case 'chargeSpent': return x.chargeSpent ?? 0;
    case 'scrapUsed': return x.scrapUsed ?? 0;
    case 'ignites': return x.ignites ?? 0;
    case 'iaiStrikes': return x.iaiStrikes ?? 0;
    case 'kineticSpent': return x.kineticSpent ?? 0;
    case 'dailiesClaimed': return 0; // counted on claim
  }
  return 0;
};
/** Progress one match adds to a mission (parameterised metrics read the mission's own fields). */
export function gainFor(m: MissionDef, x: MatchSummary): number {
  switch (m.metric) {
    case 'rigPlays': return (x.played ?? []).filter((id) => MODULES.find((d) => d.id === id)?.rig === m.rig).length;
    case 'cardPlays': return (x.played ?? []).filter((id) => id === m.card).length;
    case 'fuseHits': return (x.fused ?? []).filter((id) => id === m.fuse).length;
    case 'beatRig': return x.won && x.rival === m.vs ? 1 : 0;
    case 'rigFinished': return x.finished && x.rig === m.rig ? 1 : 0;
    case 'masteryXp': return x.rig === m.rig ? Math.max(0, x.masteryXp ?? 0) : 0;
    case 'modeFinished': return x.finished && x.mode === m.mode ? 1 : 0;
    case 'modeWins': return x.won && x.mode === m.mode ? 1 : 0;
    default: return gain(m.metric, x);
  }
}

/** `only`: count this match toward these missions alone (Port Direct counts only toward Port Direct missions). */
export function applyMatch(s: MissionState | undefined, x: MatchSummary, now: Date, unlocked: RigId[], only?: (m: MissionDef) => boolean): MissionState {
  const st = freshState(s, now);
  const { daily, weekly, event, featured } = activeMissions(now, unlocked);
  const progress = { ...st.progress };
  for (const m of [...daily, ...weekly, ...event.tiers, ...featured.tiers]) {
    if (tierLocked(m, unlocked) || (only && !only(m))) continue;
    progress[m.id] = Math.min(m.goal, (progress[m.id] ?? 0) + gainFor(m, x));
  }
  return { ...st, progress };
}

/** Claim a finished mission or event tier. Returns the new state, the Cred earned (0 if not claimable) and any item to grant. */
export function claim(s: MissionState | undefined, id: string, now: Date, unlocked: RigId[]): { state: MissionState; cred: number; item?: string } {
  const st = freshState(s, now);
  const { daily, weekly, event, featured } = activeMissions(now, unlocked);
  const m = [...daily, ...weekly, ...event.tiers, ...featured.tiers].find((x) => x.id === id);
  if (!m || st.claimed.includes(id) || (st.progress[id] ?? 0) < m.goal) return { state: st, cred: 0 };
  const progress = { ...st.progress };
  // Claiming a daily moves the "claim N dailies" weeklies along.
  if (id.startsWith('d-')) for (const w of weekly) if (w.metric === 'dailiesClaimed') progress[w.id] = Math.min(w.goal, (progress[w.id] ?? 0) + 1);
  return { state: { ...st, progress, claimed: [...st.claimed, id] }, cred: m.reward, item: m.item };
}

const META = new Set(Object.values(PRESETS).flat());
/** Off-meta: 4+ neutral Modules that no recommended deck uses. */
export const isOffMeta = (neutrals: string[]) => neutrals.filter((id) => !META.has(id)).length >= 4;
