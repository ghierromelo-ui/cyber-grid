// ─── Dev Updates: every patch, newest first ───────────────────────────────────
// Add an entry here with every release that players can notice (new content, balance, fixes).
// The website's Dev Updates page, the home page news strip and each frame's page read from this list.
import type { RigId } from '../engine';

export type UpdateTag = 'New frame' | 'Patch' | 'Balance' | 'Feature' | 'Website';
export interface BalanceChange { rig?: RigId; card: string; before: string; after: string; dir: 'buff' | 'nerf' | 'change' }
export interface UpdateSection { heading: string; items?: string[]; balance?: BalanceChange[] }
export interface DevUpdate {
  id: string; version: string; date: string; title: string; tags: UpdateTag[];
  /** The frame this update is about, for its art and colour. */
  rig?: RigId;
  /** Art from /media (a banner or still). */
  image?: string;
  summary: string;
  sections: UpdateSection[];
}

export const UPDATES: DevUpdate[] = [
  {
    id: '1-14-0', version: '1.14.0', date: '2027-01-02', title: 'A Mastery pass for every frame', tags: ['Feature'],
    image: './media/crux-breaker.webp',
    summary: 'AEGIS-09, CHRONO-07, SALVAGE-04, ZENITH-05, TORCH-23, LOBO-13 and CRUX-08 now each have their own free 30-level Mastery pass, with 15 rewards made for that frame. Nothing in them is ever sold, and nothing expires.',
    sections: [
      { heading: 'What you can earn', items: [
        'Each frame has 15 rewards: an emblem, three titles, two card finishes, two grid stickers, a card back, two chassis skins, a Module hit effect, a passive sound, a Chain-Fuse finisher and an animated crest.',
        'The Module hit effect changes how one of that frame\'s Modules hits. The passive sound plays when your frame\'s passive fires. The finisher plays full screen when your Chain-Fuse lands.',
        'Level 30 gives the Prestige set: a prestige chassis skin, an obsidian-and-gold crest and a final title.',
        'Every other level pays Cred and Flux-Dust, and pays more the higher you climb.',
      ] },
      { heading: 'How you earn it', items: [
        'Play a frame to level up its pass: 60 XP per match, +90 for a win or +30 for a loss, +5 for each Module you play (up to 10), +40 for your Chain-Fuse and +35 for winning an Overclocked match.',
        'Pulse Ladder, Firewall Breach and PvP count in full, Sandbox Link for half. Custom Port Direct lobbies give no Mastery XP.',
        'A match you leave before Turn 3 with fewer than 3 Modules played gives no XP.',
        'Early levels come quickly; level 30 takes real mastery.',
      ] },
      { heading: 'Good to know', items: [
        'Mastery rewards are never in the Shop and can\'t be bought. Locked ones show the level that earns them.',
        'Claiming a reward no longer puts it on for you, on any pass, STRIKER-01\'s included. Wear what you like in Profile › Customize.',
        'The Module hit effect, passive sound and finisher are worn per frame, so each frame keeps its own.',
      ] },
    ],
  },
  {
    id: '1-13-2', version: '1.13.2', date: '2027-01-02', title: 'Website polish for phones, tablets and big screens', tags: ['Website'],
    image: './media/still-breach.webp',
    summary: 'A full pass over the website on every screen size: a cleaner menu on tablets, even rows of frames and modes, faster loading on phones and a few layout fixes.',
    sections: [
      { heading: 'Phones and tablets', items: [
        'On tablets the top menu now folds into the menu button instead of squashing the logo and cutting off "Play free".',
        'On small phones the "Play free" button no longer covers the Cyber-Grid logo.',
        'Phones held sideways: the home page banner now fits the screen, with one row of slide tabs.',
        'Game modes and live events fill their rows on tablets, with no empty gaps.',
        'Sections no longer stay hidden when you scroll quickly.',
        'The footer links sit in columns and are easier to tap.',
      ] },
      { heading: 'Desktop and big screens', items: [
        'All eight frames now sit in one row on the home page (two even rows of four on laptops and tablets).',
        'The home page slide tabs line up in one row, with shorter names that no longer get cut off.',
        'The slide arrows only show when there is room beside the text, so they never cover it.',
        'On very wide screens the pages use more of the width.',
      ] },
      { heading: 'Faster and fresher', items: [
        'Phones download smaller copies of the banner and character art, so the home page loads about a third lighter.',
        'New art for the FRACTURE-BREAKER patch notes, and more varied pictures on the game mode tiles.',
        'Small labels are a little larger and easier to read.',
      ] },
    ],
  },
  {
    id: '1-13-1', version: '1.13.1', date: '2027-01-01', title: 'FRACTURE-BREAKER hits harder', tags: ['Balance'], rig: 'crux',
    image: './media/crux-breaker.webp',
    summary: 'CRUX-08\'s Chain-Fuse now feels like the payoff it should be: more damage, and it no longer whiffs on an empty row. STRIKER-01\'s OMNI-BLADE gets +1 Power to keep up.',
    sections: [
      { heading: 'Balance', balance: [
        { rig: 'crux', card: 'FRACTURE-BREAKER', before: '-(2 + 1 per Kinetic + 1 per FRACTURED), at most -7', after: '-(4 + 1 per Kinetic + 1 per FRACTURED), at most -9', dir: 'buff' },
        { rig: 'crux', card: 'FRACTURE-BREAKER', before: 'Hits only the row across, even when it is empty', after: 'If no enemy stands in the row across, it hits the enemy row with the most Power', dir: 'buff' },
        { rig: 'striker', card: 'OMNI-BLADE', before: '13 Power', after: '14 Power', dir: 'buff' },
      ] },
    ],
  },
  {
    id: '1-13-0', version: '1.13.0', date: '2027-01-01', title: 'New frame: CRUX-08', tags: ['New frame'], rig: 'crux',
    image: './media/crux-banner.webp',
    summary: 'CRUX-08, the kinetic brawler behind a cracked tower shield, joins the grid. Every hit it survives is stored as Kinetic, then paid back with GLITCH and the FRACTURE-BREAKER Chain-Fuse. Plus 8 new neutral Modules for every frame.',
    sections: [
      { heading: 'CRUX-08: Kinetic Brawler', items: [
        'Unlock it in the Shop with 1500 Cred. 3 Bandwidth from Turn 1, 4 starting cards, hand limit 6.',
        'Passive, Kinetic Fracture: each time one of your Modules loses Power (from either side) and survives, you gain 1 Kinetic, up to 4. Every hit counts. A hit a Shield blocks does not.',
        'The Kinetic meter sits next to its score. Glitch-Fist, Rebound-Pulse and FRACTURE-BREAKER spend it.',
      ] },
      { heading: 'New statuses for everyone', items: [
        'FRACTURED: a Module that survives a hit below its printed Power shows crimson cracks until it is back to full Power.',
        'GLITCH: the Module\'s Ongoing effect is off. "GLITCH 1T" lasts until the end of next turn; a plain "GLITCH" lasts until the Module leaves the grid.',
      ] },
      { heading: 'Its Modules', items: [
        'Scar-Plate (1 cost, 2 Power): -1 to your strongest Module next to it. If that one survives, +2 Power here (and the hit gives 1 Kinetic).',
        'Intercept-Wall (2 cost, 3 Power): the first enemy single-target or Beam hit each turn on another of your Modules in its row hits the Wall instead, 1 weaker. If the Wall survives, the attacker gets -2.',
        'Glitch-Fist (2 cost, 3 Power): GLITCHES the enemy across from it until the end of next turn, and spends up to 2 Kinetic for -2 each.',
        'Spite-Core (3 cost, 3 Power): +1 for each FRACTURED Module on the grid (both sides, up to +5), then -1 to every other Module in its row.',
        'Rebound-Pulse (4 cost, 4 Power): spends all your Kinetic. For each one, +1 to each of your FRACTURED Modules (up to full) and -1 to every enemy in its column (up to -4).',
        'FRACTURE-BREAKER (Scar-Plate, Intercept-Wall and Glitch-Fist in a straight line; 10 Power): GLITCHES every enemy Ongoing Module, then spends all your Kinetic: -(2 + 1 per Kinetic + 1 per FRACTURED Module of yours) to every enemy in the row across, up to -7. Once per match.',
      ] },
      { heading: '8 new neutral Modules (any frame)', items: [
        'Fuse-Catalyst (2 cost, 1 Power): stands in for the one missing piece of a Chain-Fuse in a line with it. The other two must be real, different pieces.',
        'Echo-Mimic (3 cost, 1 Power): copies the Ongoing effect of a Module you landed on your last turn before it. Once per match.',
        'Null-Spike (2 cost, 2 Power): GLITCHES the enemy across from it for good. +2 Power if that switched off a working Ongoing.',
        'Pulse-Tuner (2 cost, 2 Power): looks at the top 3 cards of your deck, draws the best one and puts the rest on the bottom.',
        'Vector-Relay (1 cost, 2 Power): moves another of your Modules 1 tile diagonally. If it lands with no friend beside it, +1 Power to it.',
        'Medic-Drone (1 cost, 1 Power): restores up to 2 Power to a damaged Module next to it, plus a Shield if it was FRACTURED or stands in a fire.',
        'Spike-Capacitor (2 cost, 2 Power): when an enemy hit takes Power from it and it survives, the attacker gets -1 and it gets +1 (up to +2).',
        'Overclock-Siphon (3 cost, 3 Power): after anyone has Overclocked, +2 Power and you take the Priority Crown next turn. A working enemy Clock-Anchor still decides the order.',
      ] },
      { heading: 'Also new', items: [
        'Shop: the CRUX-08 frame, the Cobalt Fracture and Gilded Scar skins and the Fault Line card back.',
        'Missions: new daily and weekly missions for CRUX-08, and for beating it.',
        'CRUX-08 has all seven battle status panels, its own banner, poses and Chain-Fuse cut-in, and it is playable in live PvP.',
      ] },
    ],
  },
  {
    id: '1-12-1', version: '1.12.1', date: '2027-01-01', title: 'New card art: Slag-Furnace and SUPERNOVA-DRIVE', tags: ['Feature'], rig: 'torch',
    image: './media/torch-hero.webp',
    summary: 'TORCH-23 now has full card artwork for every Module: Slag-Furnace and the SUPERNOVA-DRIVE Chain-Fuse join the set.',
    sections: [
      { heading: 'New card art', items: [
        'TORCH-23: Slag-Furnace and the SUPERNOVA-DRIVE Chain-Fuse get brand-new painted cards.',
        'The full painted card shows in your hand, in the Collection and in the card viewer. Board tiles and the website card list show a close-up of the new art.',
        'Cards play exactly the same as before: only the pictures changed.',
      ] },
    ],
  },
  {
    id: '1-12-0', version: '1.12.0', date: '2027-01-01', title: 'New card art for 10 more Modules', tags: ['Feature'],
    image: './media/salvage-banner.webp',
    summary: 'Ten SALVAGE-04 and TORCH-23 Modules get brand-new full card artwork, with the whole painted card showing in your hand.',
    sections: [
      { heading: 'New card art', items: [
        'SALVAGE-04: Hot-Patch, Reroute-Cache, Garbage-Collect, Ghost-Swap, Recycle-Core and the ZERO-WASTE Chain-Fuse.',
        'TORCH-23: Ember-Cloak, Cinder-Vent, Flare-Knuckle and Backdraft-Valve. These four used to show a simple line icon and now have real art.',
        'The full painted card shows in your hand, in the Collection and in the card viewer. Board tiles and the website card list show a close-up of the new art.',
        'Cards play exactly the same as before: only the pictures changed.',
      ] },
    ],
  },
  {
    id: '1-11-0', version: '1.11.0', date: '2027-01-01', title: 'New card art for 15 Modules', tags: ['Feature'],
    image: './media/striker-banner.webp',
    summary: 'Fifteen STRIKER-01, AEGIS-09 and CHRONO-07 Modules get brand-new full card artwork, with the whole painted card showing in your hand.',
    sections: [
      { heading: 'New card art', items: [
        'STRIKER-01: Edge-Blade, Volt-Node, Arc-Blade, Lance-Blade and the OMNI-BLADE Chain-Fuse.',
        'AEGIS-09: Barrier-Bit, Cryo-Spike, Glitch-Mine, Data-Drain and the ZERO-KELVIN Chain-Fuse.',
        'CHRONO-07: Haste-Bus, Tick-Lock, Hourglass-Mine, Epoch-Rewind and the PARADOX-EDGE Chain-Fuse.',
        'The full painted card shows in your hand, in the Collection and in the card viewer. Board tiles and the website card list show a close-up of the new art.',
        'Cards play exactly the same as before: only the pictures changed.',
      ] },
    ],
  },
  {
    id: '1-10-0', version: '1.10.0', date: '2026-12-29', title: 'New frame: LOBO-13', tags: ['New frame'], rig: 'lobo',
    image: './media/lobo-banner.webp',
    summary: 'LOBO-13, the wolf-masked volt ronin, joins the grid. It MARKS one Rival Module, hunts it from anywhere on the board, and finishes it with the PHANTOM-WOLF Chain-Fuse.',
    sections: [
      { heading: 'LOBO-13: Volt-Stalker', items: [
        'Unlock it in the Shop with 1500 Cred. 3 Bandwidth from Turn 1, 4 starting cards, hand limit 6.',
        'Passive, Alpha Protocol: from Turn 2 the strongest enemy Module is MARKED with a cyan reticle that both players can see. When it leaves the grid, the next strongest is marked.',
        'Each time one of your Modules moves, or lands with no friendly Module beside it (ISOLATED), you gain +1 Hunt, up to +2 a turn. Your next hit on the MARKED enemy that turn deals the Hunt as extra damage.',
        'ISOLATED counts only the four tiles beside a Module, not the diagonals: the corners and the centre never touch each other.',
      ] },
      { heading: 'Its Modules', items: [
        'Fang-Tracer (1 cost, 2 Power): MARKS the enemy on the mirrored tile, or the strongest in its column. +1 Power if ISOLATED.',
        'Volt-Step (1 cost, 2 Power): swaps places with another of your Modules. +1 Power each time it moves, up to +2.',
        'Iai-Sheath (2 cost, 2 Power): lands SHEATHED, then next turn strikes the MARKED enemy for -3 wherever it is, in the Quick step with Visor-Shot, and blinks to an empty diagonal tile. Stasis holds it back one turn.',
        'Static-Cloak (2 cost, 3 Power): if ISOLATED, it turns UNTARGETABLE until the end of next turn and pushes the MARKED enemy away from its friends. Single-target effects skip a cloaked Module; area, row, column and fire damage still land.',
        'Cross-Fang (3 cost, 3 Power): -2 to every enemy diagonally next to its mirrored tile. Hitting the MARKED one gives +1 Bandwidth next turn.',
        'PHANTOM-WOLF (Fang-Tracer, Volt-Step and Iai-Sheath in a straight line, diagonals included; 9 Power): -5 to the MARKED enemy, straight through Shields if it stands alone, then it blinks and slashes the cross around its new mirrored tile for -2. Once per match.',
      ] },
      { heading: 'Also new', items: [
        'Board: MARKED, Sheathed and Cloaked Modules are labelled on their tiles.',
        'Shop: the LOBO-13 frame, the Crimson Fang and White Ghost skins and the Moon Fang card back.',
        'Missions: new daily and weekly missions for LOBO-13, and for beating it.',
        'LOBO-13 has all seven battle status panels, its own banner, poses and Chain-Fuse cut-in, and it is playable in live PvP.',
      ] },
    ],
  },
  {
    id: '1-9-0', version: '1.9.0', date: '2026-12-28', title: 'New frame banners and battle status panels', tags: ['Feature', 'Website'],
    image: './media/aegis-banner.webp',
    summary: 'STRIKER-01, AEGIS-09, CHRONO-07, SALVAGE-04 and ZENITH-05 get brand-new banner art, and in battle each side now shows a live status panel of its frame that reacts to the fight.',
    sections: [
      { heading: 'Battle status panels', items: [
        'The small bots next to the scores are replaced by a status panel showing your frame\'s face, and your rival\'s. It changes as the match goes.',
        'Normal: the match is even.',
        'Critical: one of your Modules just got destroyed, weakened or frozen.',
        'Sync Link: you just landed a Chain-Fuse.',
        'Panic: you are 5 or more Power behind, or you lost the match.',
        'Evil: you are 5 or more Power ahead, or you won the match.',
        'Twin Core: the stakes are Overclocked and the score is close.',
        'Overdrive: it is the final turn and the score is within 3.',
        'Each change flashes in with the panel\'s name, so you can read the state of the fight at a glance. Every frame, including TORCH-23, has all seven panels.',
      ] },
      { heading: 'New banners', items: [
        'New close-up banners for STRIKER-01, AEGIS-09, CHRONO-07, SALVAGE-04 and ZENITH-05. AEGIS-09 has a banner for the first time.',
        'In the game they show on featured events, in the Shop, on the VS screen, in Chain-Fuse cut-ins and behind passive callouts.',
        'On the website they lead each character page, the roster cards and the live events.',
      ] },
    ],
  },
  {
    id: '1-8-1', version: '1.8.1', date: '2026-12-28', title: 'Smooth main menu', tags: ['Patch'],
    image: './media/still-striker-dash.webp',
    summary: 'Fixed the main menu lagging and slowing the game down, especially on phones.',
    sections: [
      { heading: 'Fixes', items: [
        'The OP-LINK main menu runs smoothly again: on a slow phone it went from about 7 frames a second to about 57. It looks the same.',
        'Your bot still floats gently on the main menu; its glow is now painted behind it instead of being redrawn every frame.',
        'Turning the menu wheel is smooth too: it no longer redraws your bot or the whole screen on every turn, and the arena particles behind the menu pause while it is open.',
      ] },
    ],
  },
  {
    id: '1-8-0', version: '1.8.0', date: '2026-12-28', title: 'OP-LINK main menu', tags: ['Feature'],
    image: './media/still-striker-dash.webp',
    summary: 'The game opens on a new main menu built like a handheld Operator device: your bot takes the stage from the waist up, and every section turns on a compact scroll wheel beside it.',
    sections: [
      { heading: 'Main menu', items: [
        'Your bot fills the screen from the waist up in its current skin, palette and visor, with a floating card showing its name, frame, rank and Cred. Tap your bot to open your Profile.',
        'The menu stays compact on the right so your bot gets the spotlight, on desktop and on phones held upright.',
        'Battle, Live PvP, Missions, Collection, Shop and Profile turn on a scroll wheel. Scroll, swipe or use the arrow keys to turn it; tap a button to bring it to the middle, then tap it again or press Open.',
        'The wheel remembers where you left it when you come back from a section.',
        'Missions and Shop still show a badge when something is ready to claim.',
      ] },
    ],
  },
  {
    id: '1-7-1', version: '1.7.1', date: '2026-12-28', title: 'Player feedback patch', tags: ['Patch', 'Feature', 'Website'],
    image: './media/torch-punch.webp', rig: 'torch',
    summary: 'Chain-Fuses now tear across the board as a cut-in, the Battle menu shows clearly what you picked, the Shop loses its stripes, and the website gets a rulebook, a full card list and this Dev Updates page.',
    sections: [
      { heading: 'Battle', items: [
        'Chain-Fuse cut-in: a torn ribbon in the frame\'s own colour tears across the board with the bot, the fuse name and a double "!!". The board stays visible behind it.',
        'Battle menu: the mode you pick gets a yellow border and a "Selected" tag; the others dim. Live PvP lights up before its screen opens.',
      ] },
      { heading: 'Shop', items: ['Plain backgrounds behind every item card, the stall and the shop screen. No more stripes or grid lines.'] },
      { heading: 'Website', items: [
        'New How to Play page: the basics, every card word and every frame in short lines.',
        'New Cards page: every Module and Chain-Fuse, grouped by frame, with filters and search.',
        'New character pages for every frame, and this Dev Updates page.',
        'Fixed: the card list stayed invisible on phones.',
      ] },
    ],
  },
  {
    id: '1-7-0', version: '1.7.0', date: '2026-12-28', title: 'TORCH-23: Wildfire', tags: ['New frame', 'Balance'],
    image: './media/torch-hero.webp', rig: 'torch',
    summary: 'A new frame sets the grid on fire. TORCH-23 brings IGNITED tiles, the SUPERNOVA-DRIVE fuse and six new neutral Modules that any deck can use.',
    sections: [
      { heading: 'New frame: TORCH-23', items: [
        'Thermal Area-Denial frame. Unlock it with 1,500 Cred.',
        'Passive, Afterburner Core: your Modules never burn, and the first Module you play onto a fire each turn gets +1 Power.',
        'Signature Modules: Cinder-Vent, Ember-Cloak, Flare-Knuckle, Backdraft-Valve, Slag-Furnace.',
        'Chain-Fuse: SUPERNOVA-DRIVE (9 Power). Straight lines only.',
        'Flame Burst signature move, two skins, the Wildfire card back and new missions.',
      ] },
      { heading: 'New mechanic: IGNITED tiles', items: [
        'A tile on fire burns the enemy standing on it for -1 Power at the end of each turn, for 2 turns. Shields soak it first.',
        'At most 4 fires burn at once: lighting a fifth puts out the oldest.',
      ] },
      { heading: 'New neutral Modules', items: ['Cryo-Scrubber, Mirage-Relay, Thermal-Conduit, Magnet-Rail, Ash-Harvester and Overload-Vent.'] },
      { heading: 'Balance', balance: [
        { rig: 'torch', card: 'Cinder-Vent', before: '2 Power', after: '3 Power', dir: 'buff' },
        { rig: 'torch', card: 'Flare-Knuckle', before: '-2 Power across (-3 on a fire)', after: '-3 Power across, fire or not', dir: 'buff' },
      ] },
      { heading: 'Balance notes', items: ['TORCH-23 tested at 48.8% with its recommended deck over 43,200 bot matches. Every frame sits between 47% and 53%.'] },
    ],
  },
  {
    id: '1-6-0', version: '1.6.0', date: '2026-12-28', title: 'Depth Engine', tags: ['Feature', 'Patch'],
    image: './media/zenith-banner.webp', rig: 'zenith',
    summary: 'Build any deck you like, 12 new neutral Modules, tile states, the Priority Crown and the Scrap Heap. ZENITH-05 gets full card artwork.',
    sections: [
      { heading: 'Deckbuilding', items: ['Unrestricted deckbuilding: one copy of any card, 12 cards a deck.', '12 new neutral Modules.'] },
      { heading: 'New mechanics', items: [
        'Tile states: a Scorched tile gives the next Module placed there -1, an Overcharged tile gives it +1.',
        'Priority Crown: decides whose effects go first within each step.',
        'Scrap Heap: UNINSTALLed Modules go here, and some cards use it.',
      ] },
      { heading: 'Art', items: ['ZENITH-05\'s cards get full artwork, the new direction for every card.'] },
      { heading: 'Game', items: ['How to Play shortened to five one-picture cards.', 'Fixed: the deck save bar and the PvP start buttons.'] },
    ],
  },
  {
    id: '1-5-0', version: '1.5.0', date: '2026-12-28', title: 'Live PvP and the Arena UI', tags: ['Feature', 'Patch'],
    image: './media/still-clash.webp',
    summary: 'Play real Rivals in Live PvP with its own leaderboard. The whole game gets an arena look, LUTO-10 opens the Shop, and a slamming VS screen starts every match.',
    sections: [
      { heading: 'Live PvP', items: ['Quick Match against real players for PvP Rating, or challenge a friend with a code.', 'PvP leaderboard on the website.', 'New frame select screen for Live PvP.'] },
      { heading: 'Arena UI', items: ['Full artwork on every tab, colour-coded menu tiles and a side rail.', 'LUTO-10, keeper of the data vault, runs the Shop.', 'Every passive now shows a visible callout when it triggers.'] },
      { heading: 'Fixes', items: ['PvP turns no longer lock in empty after the first minute.'] },
    ],
  },
  {
    id: '1-4-0', version: '1.4.0', date: '2026-12-27', title: 'ZENITH-05 and Season 1', tags: ['New frame', 'Feature', 'Balance'],
    image: './media/zenith-banner.webp', rig: 'zenith',
    summary: 'ZENITH-05 charges up and burns rows off the grid. Season 1 begins, with featured frame events, ten daily missions and readable battles.',
    sections: [
      { heading: 'New frame: ZENITH-05', items: ['Charge / Beam Burst frame. End a turn with Bandwidth left to bank a Charge; its biggest Beam cashes them in on the final turn.', 'Chain-Fuse: ZENITH-RAY.'] },
      { heading: 'Season 1', items: ['The first Pulse Ladder season starts.', 'Featured frame events with six reward tiers.', '60-second turns, ten daily and eight weekly missions.'] },
      { heading: 'Battle', items: ['Every battle action stays on screen at least 10 seconds. Tap to skip.', 'Each attack is spotlit so you can follow it.', 'The tutorial is a step-by-step walkthrough, with FLUSH and UNINSTALL lessons. Finish it once for 200 Cred and the Cadet Emblem.'] },
      { heading: 'Balance', items: ['Chain-Fuses land 3 to 5 times more often. Every frame stays in balance.'] },
    ],
  },
  {
    id: '1-3-0', version: '1.3.0', date: '2026-12-27', title: 'SALVAGE-04 and six turns', tags: ['New frame', 'Feature'],
    image: './media/salvage-banner.webp', rig: 'salvage',
    summary: 'Matches go to six turns, every frame gets FLUSH and UNINSTALL, and SALVAGE-04 turns them into a weapon.',
    sections: [
      { heading: 'New frame: SALVAGE-04', items: ['Recycle / Hand Control frame. Unlock it with 1,500 Cred.', 'Chain-Fuse: ZERO-WASTE.'] },
      { heading: 'Rules', items: ['Matches last 6 turns.', 'FLUSH: send a card to the bottom of your deck and draw a new one. Once a turn; the first one is free.', 'UNINSTALL: scrap one of your own Modules to free its tile.'] },
      { heading: 'Accounts', items: ['Guests can bind their profile to an account from inside the game.', 'New Cyber-Grid logo everywhere.'] },
    ],
  },
  {
    id: '1-2-0', version: '1.2.0', date: '2026-12-26', title: 'The website, accounts and leaderboards', tags: ['Website', 'Balance', 'Feature'],
    image: './media/still-drill.webp',
    summary: 'Cyber-Grid gets a home on the web, with accounts that save your progress on every device and a live leaderboard. Two Chain-Fuses are reworked.',
    sections: [
      { heading: 'Website and accounts', items: ['The Cyber-Grid website, with the trailer, every frame and the leaderboard.', 'Free accounts: your bot, decks and rank follow you to every device.'] },
      { heading: 'Battle', items: ['Card backs, a matchmaking screen and the Bandwidth orb.', 'Slower turns with a recap and clearer Power.', 'Landscape layout for phones.'] },
      { heading: 'Balance', balance: [
        { card: 'OMNI-BLADE', before: 'Previous effect', after: 'Destroys every enemy in its row', dir: 'change' },
        { card: 'RAIL-BEAM', before: 'Could not be debuffed', after: 'Can be debuffed and destroyed; lower Power', dir: 'nerf' },
      ] },
    ],
  },
  {
    id: '1-1-0', version: '1.1.0', date: '2026-12-25', title: 'Progression', tags: ['Feature'],
    image: './media/still-striker-dash.webp', rig: 'striker',
    summary: 'The Battle Hub, the 100-rank Pulse Ladder, 30-level frame Mastery and the cosmetic rewards registry.',
    sections: [
      { heading: 'Progression', items: ['JACK-IN Battle Hub and the Pulse Ladder.', 'Frame Mastery: 30 free levels of looks per frame.', 'Rewards registry, wallet and cosmetic equip slots.'] },
      { heading: 'Passives', items: ['Every frame passive audited: each part now triggers and matters.'] },
    ],
  },
  {
    id: '1-0-0', version: '1.0.0', date: '2026-12-21', title: 'CHRONO-07 expansion', tags: ['New frame', 'Feature'],
    image: './media/chrono-banner.webp', rig: 'chrono',
    summary: 'CHRONO-07 bends time with timers, mines and a once-a-match rewind. Cred missions and a fully free cosmetic shop arrive.',
    sections: [
      { heading: 'New frame: CHRONO-07', items: ['Time Control frame with timers and mines.', 'Chain-Fuse: PARADOX-EDGE.'] },
      { heading: 'Economy', items: ['Cred missions and weekly events.', 'A cosmetic shop with no real-money prices.'] },
    ],
  },
];

export const updateById = (id: string) => UPDATES.find((u) => u.id === id);
export const updatesFor = (rig: RigId) => UPDATES.filter((u) => u.rig === rig || u.sections.some((s) => s.balance?.some((b) => b.rig === rig)));
export const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
