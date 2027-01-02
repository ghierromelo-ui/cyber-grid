import { EMOTES, HIT_FX, TRIM_SRC, emoteById, regItem } from './cosmetics';
import { RIG_LOOK } from './masteryRegistry';
import { UltFinisher } from './MasteryFx';
import { SparkBurst } from './Particles';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import {
  RIGS, TILES, TUTORIAL_RIVAL, TUTORIAL_STEPS, aiAcceptsOverclock, aiWantsOverclock, answerOverclock, canOverclock, MAX_TURNS, isFinalTurn, lastTurn, canFlush, flushCard, flushCost, canUninstall, uninstallCost, aiFlush, chooseTurn,
  abortStakes, cardCost, firstToResolve, hiddenFrom, isSheathed, isUntargetable, isGlitched, GLITCH_FOREVER, MAX_KINETIC, createMatch, disconnect, emptyAdjacent, isLocked, moduleDef, opponent, overclock, playCost, power, powerBreakdown, resolveTurn, scores, unitAt,
  frameState, type Card, type GameEvent, type Loadout, type MatchResult, type MatchState, type Play, type PlayerId, type ReplayAction, type ReplayLog, type RigId, type TileId,
  type TileState,
} from '../engine';
import { CardPic, Glyph } from './Art';
import { Bot, type BotAction, type Mood } from './Bot';
import { Hud, hudState } from './Hud';
import { audio, type Section, type Sfx } from './audio';
import { Backdrop, SoundToggles } from './Fx';
import { TutorialCoach } from './TutorialCoach';
import { CardFace, UnitFace, describeDef } from './CardView';
import { Guide } from './Guide';
import { CutIn, Feed, FuseCine, HOLD, type FeedTurn } from './BattleFx';
import { eventsToView, startLockstep, step as lockStep, toView, type Lockstep } from './pvpSync';
import { act as pvpAct, allActions, claimForfeit, getMatch, ping as pvpPing, report as pvpReportApi, type PvpAction, type PvpKind, type PvpMatch } from '../net/pvp';
import type { Report } from './settle';
import { RewardReport } from './Rewards';
import type { ModeId } from './modes';
import { itemById, type Looks } from './shop';
import { TUTORIAL_REWARD } from './profile';
import { SIG_ACTION, SIG_SFX } from './rigInfo';
import { ReplayViewer } from './Replay';
import { CardBack, DEFAULT_BACK, RIG_BACK } from './CardBack';
import { Matchmaking, VsSplash } from './Matchmaking';
import { BattleCardView } from './BattleCard';
import { TickCtx, TickNum, type TickTiming } from './TickNum';
import { withPayoffs, type PEvent } from './payoffs';
import { SPEEDS, SPEED_NAME, setBattlePrefs, useBattlePrefs, type Speed } from './battlePrefs';

const TURN_SECONDS = 60;
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How fast a turn plays out. Normal is deliberately slow enough to read every step. */
/** Animation length (the strike, the hit, the count). The step itself then stays up for DWELL. */
const SPEED_X: Record<Speed, number> = { normal: 2.4, slow: 3, step: 2.4 };
/** Every action stays on screen at least this long; tap (or Next) moves on sooner. */
const DWELL: Record<Speed, number> = { normal: 10000, slow: 15000, step: Infinity };
/** Reading time: every step stays up long enough to read its line twice over (about 180 words a minute). */
const READ_X: Record<Speed, number> = { slow: 1.4, normal: 1.2, step: 1.2 };
const readMs = (text: string) => 1800 + text.split(/\s+/).length * 330;
/** Steps that start a new link in a combo chain. */
const ANCHOR = new Set<GameEvent['kind']>(['step', 'place', 'collide', 'bounce', 'fuse']);
/** Steps shown as a spotlit duel: the board dims, the attacker lunges, the target takes the hit. */
const COMBAT_KINDS = new Set<GameEvent['kind']>(['buff', 'debuff', 'destroy', 'blocked', 'stasis', 'lock', 'disable', 'purge', 'echo', 'detonate']);
/** Steps that spotlight one card without an attacker (a card landing, a clash). */
const SPOT_KINDS = new Set<GameEvent['kind']>(['place', 'collide', 'bounce', 'timer', 'info', 'passive']);
/** The passive cut-in banner stays this long; then it clears so the board shows the Power landing. */
const CUTIN_MS = 4000;
/** Events worth a line in the end-of-turn recap. */
const RECAP_KINDS = new Set<GameEvent['kind']>(['place', 'collide', 'bounce', 'buff', 'debuff', 'blocked', 'lock', 'disable', 'fuse', 'destroy', 'stasis', 'detonate', 'echo', 'rewind', 'passive', 'purge']);
interface Recap { turn: number; before: { p1: number; p2: number }; after: { p1: number; p2: number }; lines: GameEvent[] }
/** SALVAGE-04's Scrap Charges (0-3). */
/** A meter changed by a passive: it bumps, and the passive's result floats beside it (in playback and while planning, e.g. a FLUSH). */
interface MeterFx { badge?: string }
function useMeterPop(n: number) {
  const last = useRef(n);
  const [pop, setPop] = useState<{ d: number; k: number } | null>(null);
  useEffect(() => {
    if (n === last.current) return;
    setPop({ d: n - last.current, k: Date.now() }); last.current = n;
    const id = setTimeout(() => setPop(null), 3500);
    return () => clearTimeout(id);
  }, [n]);
  return pop;
}
function Meter({ n, fx, kind }: { n: number; fx?: MeterFx; kind: 'scrap' | 'charge' | 'kinetic' }) {
  const pop = useMeterPop(n);
  const scrap = kind === 'scrap';
  const max = kind === 'kinetic' ? MAX_KINETIC : 3;
  const word = scrap ? 'Scrap' : kind === 'kinetic' ? 'Kinetic' : 'Charge';
  const text = fx?.badge ?? (pop ? `${pop.d > 0 ? '+' : ''}${pop.d} ${word} · ${n}/${max}` : null);
  return <span key={pop?.k ?? 0} className={`scrapm ${scrap ? '' : kind === 'kinetic' ? 'kin' : 'zchg'} ${n >= max ? 'full' : ''} ${pop ? 'bump' : ''}`} role="img" aria-label={`${scrap ? 'Scrap Charges' : kind === 'kinetic' ? 'Kinetic' : 'Charges'} ${n} of ${max}`}
    title={scrap ? `Scrap Charges ${n}/3: each FLUSH or UNINSTALL adds one` : kind === 'kinetic' ? `Kinetic ${n}/${max}: +1 each time one of your Modules loses Power and survives` : `Charges ${n}/3: end a turn with Bandwidth unspent to add one`}>
    {scrap ? '♻' : kind === 'kinetic' ? '✦' : '⚡'}{Array.from({ length: max }, (_, k) => <i key={k} className={k < n ? 'on' : ''} />)}
    {text && <b className={`meterpop ${pop && pop.d < 0 ? 'down' : ''}`}>{text}</b>}
  </span>;
}
const ScrapMeter = ({ n, fx }: { n: number; fx?: MeterFx }) => <Meter n={n} fx={fx} kind="scrap" />;
const ChargeMeter = ({ n, fx }: { n: number; fx?: MeterFx }) => <Meter n={n} fx={fx} kind="charge" />;
const KineticMeter = ({ n, fx }: { n: number; fx?: MeterFx }) => <Meter n={n} fx={fx} kind="kinetic" />;
const TILE_TIP = {
  scorched: (st: TileState) => `Scorched by ${st.by}: the next Module placed here gets -1 Power. Fades at the end of next turn.`,
  overcharged: (st: TileState) => `Overcharged by ${st.by}: the next Module placed here gets +1 Power. Fades at the end of next turn.`,
  ignited: (st: TileState) => `IGNITED by ${st.owner === 'p1' ? 'your' : "Rival's"} ${st.by}: at the end of each turn, ${st.owner === 'p1' ? 'a Rival' : 'your'} Module standing here takes -1 Power (Shields soak it first). ${st.turns ?? 1} turn${(st.turns ?? 1) === 1 ? '' : 's'} left. At most 4 tiles burn at once.`,
} as const;
const tileBadge = (st: TileState) => (st.kind === 'ignited' ? `🔥 ${st.turns ?? 1}T` : st.kind === 'scorched' ? '🔥 −1' : '⚡ +1');
/** Priority Crown: who resolves first this turn. */
function Crown({ on, why }: { on: boolean; why: string }) {
  return on ? <span className="pcrown" role="img" aria-label={`Priority Crown: ${why}`} title={why}>♛</span> : null;
}
/** Scrap Heap counter: tap to open the drawer (open information for both players). */
function HeapBtn({ n, onOpen, who }: { n: number; onOpen: () => void; who: string }) {
  return <button className="heapbtn" onClick={onOpen} aria-label={`${who} Scrap Heap: ${n} card${n === 1 ? '' : 's'}`} title={`${who} Scrap Heap: every FLUSHed and UNINSTALLed card`}>♻ {n}</button>;
}
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
/** Plain words for who is ahead. */
function leadText(p1: number, p2: number, opening = false, last = MAX_TURNS) {
  if (p1 > p2) return `You lead by ${p1 - p2}`;
  if (p2 > p1) return `Rival leads by ${p2 - p1}`;
  return opening ? `Most Power after turn ${last} wins` : 'Tied';
}

const SFX: Partial<Record<GameEvent['kind'], Sfx>> = {
  purge: 'blocked',
  place: 'place', collide: 'collide', bounce: 'debuff', reveal: 'deal', buff: 'buff', debuff: 'debuff', blocked: 'blocked',
  lock: 'freeze', disable: 'debuff', fuse: 'fuse', destroy: 'destroy', step: 'deal',
  stasis: 'freeze', timer: 'tick', detonate: 'destroy', echo: 'buff', rewind: 'overclock', passive: 'buff',
};
const SHAKE: Partial<Record<GameEvent['kind'], number>> = { destroy: 7, fuse: 11, collide: 4, debuff: 3, detonate: 9, rewind: 12 };
const sigMove = (rig: RigId): BotAction => SIG_ACTION[rig];
/** Tile centre in % of the board, for beams drawn over it. */
const tileXY = (t: TileId) => ({ x: (((t - 1) % 3) * 2 + 1) * (100 / 6), y: (Math.floor((t - 1) / 3) * 2 + 1) * (100 / 6) });

interface Playback { before: MatchState; after: MatchState; events: PEvent[]; idx: number }
type Inspect = { kind: 'card'; defId: string; uid?: string } | { kind: 'unit'; uid: string } | null;

/** How a bot owned by `me` feels about an event. */
function eventMood(e: GameEvent, me: PlayerId): Mood {
  const mine = e.owner === me;
  switch (e.kind) {
    case 'fuse': return mine ? 'hype' : 'worried';
    case 'destroy': return mine ? 'hurt' : 'hype';
    case 'debuff': case 'stasis': return mine ? 'hurt' : 'happy';
    case 'detonate': case 'rewind': case 'echo': return mine ? 'hype' : 'worried';
    case 'buff': return mine ? 'happy' : 'worried';
    case 'blocked': return mine ? 'happy' : 'worried';
    case 'passive': return mine ? 'hype' : 'worried';
    case 'collide': return e.owner ? (mine ? 'happy' : 'hurt') : 'think';
    case 'place': return mine ? 'happy' : 'idle';
    case 'step': return 'think';
    default: return mine ? 'happy' : 'worried';
  }
}

export interface MatchProps {
  match: MatchState; setMatch: (m: MatchState) => void; looks?: Looks;
  /** Battle Hub mode and how strong the Rival bot plays. */
  mode: ModeId; modeLabel: string;
  /** Unlocked emote ids (Rig Mastery). */
  emotes?: string[]; rivalLabel?: string; ai?: { samples: number; noise: number };
  bot: { name: string; rig: RigId; tagline?: string };
  tutorial: boolean;
  /** First tutorial finish: show the one-time reward on the result screen. */
  tutorialReward?: boolean;
  /** Seed + loadouts for this match; moves are appended here as they happen. Null in the tutorial. */
  replay?: ReplayLog | null;
  /** Settle the match; returns what was earned, for the result screen. */
  onFinish: (r: MatchResult, fuses: number, log?: ReplayLog, tel?: MatchState['telemetry'], rival?: RigId) => Report | undefined;
  onRematch: () => void; onExit: () => void; rematchLabel?: string;
  /** Live PvP: the server match and this player's canonical seat. Turns come from the shared action log, not a bot. */
  pvp?: PvpSeat;
}
export interface PvpSeat { id: string; seat: PlayerId; rivalName: string; ranked: boolean; seed: number; p1: Loadout; p2: Loadout }

export function MatchScreen(props: MatchProps) {
  const { match, setMatch, tutorial } = props;
  const [plan, setPlan] = useState<Play[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [inspect, setInspect] = useState<Inspect>(null);
  const [cryoFor, setCryoFor] = useState<string | null>(null);
  /** UNINSTALL chosen this turn: the tile of your Module to scrap first (it is then free for a play). */
  const [purge, setPurge] = useState<TileId | null>(null);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const { speed: prefSpeed, recaps } = useBattlePrefs();
  // The tutorial moves on by itself: its coach bubbles wait for the playback.
  const speed: Speed = tutorial && prefSpeed === 'step' ? 'normal' : prefSpeed;
  const setSpeed = (v: Speed) => setBattlePrefs({ speed: v });
  const [paused, setPaused] = useState(false);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [feed, setFeed] = useState<FeedTurn[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  // Rig Mastery: battle emotes, hit VFX and the Master Chassis finisher.
  // Grid stickers: open the wheel, pick a sticker, then tap a tile to pin it (your planning turn only).
  const emotes = EMOTES.filter((e) => props.emotes?.includes(e.id));
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [arming, setArming] = useState<string | null>(null);
  const [pins, setPins] = useState<{ tile: TileId; id: string; n: number }[]>([]);
  const lastPin = useRef(0);
  const pickEmote = (id: string) => { setEmoteOpen(false); setArming(id); audio.sfx('tap'); boardRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const pinEmote = (tile: TileId) => {
    const id = arming!; setArming(null);
    if (Date.now() - lastPin.current < 1200) return; // light spam guard
    lastPin.current = Date.now(); audio.sfx('buff');
    // One sticker per tile and at most three on the board.
    setPins((ps) => [...ps.filter((p) => p.tile !== tile), { tile, id, n: (ps.at(-1)?.n ?? 0) + 1 }].slice(-3));
  };
  const hitFxDef = props.looks?.hitFx ? HIT_FX[props.looks.hitFx] : undefined;
  const hitFx = (defId?: string) => !!hitFxDef && !!defId && hitFxDef.cards.includes(defId) && ev?.owner === 'p1';
  const ranked = props.mode === 'ladder';
  const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);
  const [toast, setToast] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | 'quit' | 'deck' | 'help' | 'feed' | 'menu' | 'heap-p1' | 'heap-p2'>(null);
  const [drag, setDrag] = useState<{ uid: string; x: number; y: number } | null>(null);
  const [hoverTile, setHoverTile] = useState<TileId | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const aiPlan = useRef<{ turn: number; plays: Play[]; purge: TileId | null }>({ turn: 0, plays: [], purge: null });
  const aiRaiseChecked = useRef(0);
  const finished = useRef(false);
  const fuseCount = useRef(0);
  const moves = useRef<ReplayAction[]>([]);
  const rec = (a: ReplayAction) => { moves.current.push(a); };
  const [review, setReview] = useState(false);
  const dragRef = useRef<{ uid: string; x0: number; y0: number; active: boolean } | null>(null);
  // ── Presentation state (VFX, intro, banners) ──
  // Matchmaking screen first (not in the tutorial), then straight into the match.
  const [searching, setSearching] = useState(!tutorial && !props.pvp); // PvP: the lobby already found the Rival
  // Then the full-art VS split screen (PvP too: its lobby already found the Rival).
  const [vsUp, setVsUp] = useState(!tutorial);
  const intro = searching || vsUp;
  const [turnFx, setTurnFx] = useState<number | null>(null);
  /** How long one event stays up at the chosen speed (pop-ups fade out at the end of it). */
  const holdMs = (k: GameEvent['kind']) => (HOLD[k] ?? 1100) * SPEED_X[speed];
  /** Long enough for the animation and to read the line; a combo payoff gets its own full beat. */
  const holdOf = (e: PEvent) => Math.min(7000, Math.max(e.payoff ? 2900 * SPEED_X[speed] : holdMs(e.kind), e.kind === 'step' ? 0 : readMs(e.detail ?? e.text) * READ_X[speed]));
  /** How long a step stays before moving on by itself: phase headers briefly, every action at least 10 s. */
  const dwellOf = (e: PEvent) => (e.kind === 'step' ? 2200 : Math.max(DWELL[speed], holdOf(e)));
  const [revealFx, setRevealFx] = useState(0);
  const [ocFx, setOcFx] = useState<{ stakes: number; by: PlayerId } | null>(null);
  const [acting, setActing] = useState<{ who: PlayerId; n: number } | null>(null);
  const bannerTurn = useRef(0);
  const lastStakes = useRef(match.stakes);
  const boardRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const shake = useCallback((px: number, el: 'board' | 'main' = 'board') => {
    if (reduced) return;
    const node = el === 'board' ? boardRef.current : mainRef.current;
    node?.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-px}px,${px / 2}px) rotate(-.4deg)` }, { transform: `translate(${px}px,${-px / 2}px) rotate(.4deg)` },
      { transform: `translate(${-px / 2}px,0)` }, { transform: 'translate(0,0)' }], { duration: 380, easing: 'ease-out' });
  }, []);

  const me = match.players.p1;
  const rival = match.players.p2;
  const pvp = props.pvp;
  // PvP: after locking in, the turn is sent and waits for the Rival's; nothing more to plan.
  const [lockedTurn, setLockedTurn] = useState(0);
  const [pvpReady, setPvpReady] = useState(!pvp);
  const pvpWaiting = !!pvp && lockedTurn === match.turn && match.phase === 'planning' && !playback;
  const planning = match.phase === 'planning' && !playback && !intro && !recap && pvpReady && !pvpWaiting;
  // Stickers belong to one turn: drop them when the next turn's planning starts.
  useEffect(() => { if (!planning) { setArming(null); setEmoteOpen(false); } }, [planning]);
  useEffect(() => { setPins([]); }, [match.turn]);
  const purgeCost = purge !== null ? uninstallCost(match, 'p1') : 0;
  const spent = playCost(match, 'p1', plan) + purgeCost;
  const bwLeft = me.bandwidth - spent;
  const step = tutorial ? TUTORIAL_STEPS[stepIdx] ?? null : null;
  const coach = step && !playback && match.phase !== 'ended' && step.turn === match.turn ? step : null;

  const ev = playback ? playback.events[playback.idx] : null;
  const view: MatchState = playback && ev?.frame ? frameState(playback.before, ev.frame) : match;
  /** LOBO-13 MARKs on the board: unit uid → the player who marked it. Both players see them. */
  const marks = new Map<string, PlayerId>();
  for (const p of ['p1', 'p2'] as PlayerId[]) { const id = view.players[p].markUid; if (id && view.units[id] && view.units[id].owner !== p) marks.set(id, p); }
  const sc = scores(view);

  const flash = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 2400); return () => clearTimeout(id); }, [toast]);

  // ── Turn banner + card deal each new planning phase ──
  useEffect(() => {
    if (intro || playback || recap || match.phase !== 'planning' || bannerTurn.current === match.turn) return;
    bannerTurn.current = match.turn;
    setTurnFx(match.turn);
    audio.sfx('turn');
    const id = setTimeout(() => setTurnFx(null), 2300);
    return () => clearTimeout(id);
  }, [intro, playback, recap, match.phase, match.turn]);
  // ── Overclock slam ──
  useEffect(() => {
    if (match.stakes > lastStakes.current) {
      setOcFx({ stakes: match.stakes, by: match.pendingRaiseBy ?? 'p1' });
      audio.sfx('overclock');
      setTimeout(() => shake(12, 'main'), 600);
      const id = setTimeout(() => setOcFx(null), 2600);
      lastStakes.current = match.stakes;
      return () => clearTimeout(id);
    }
    lastStakes.current = match.stakes;
  }, [match.stakes, match.pendingRaiseBy, shake]);
  // ── Each reveal event: sound, shake and the attacking bot's signature move ──
  useEffect(() => {
    if (!ev) return;
    // Rig Mastery stinger: your own Chain-Fuses play Turbine Redline instead.
    const stinger = ev.kind === 'fuse' && ev.owner === 'p1' && props.looks?.stinger ? 'turbine' as const : null;
    const fx = stinger ?? SFX[ev.kind];
    if (fx) audio.sfx(fx);
    if ((ev as PEvent).payoff && !reduced) {
      const mine = (ev as PEvent).beneficiary === 'p1';
      setTimeout(() => audio.sfx(mine ? 'reveal' : 'debuff'), 120);
      if (mine) setTimeout(() => audio.sfx('buff'), 0.36 * holdOf(ev as PEvent));
    }
    const px = SHAKE[ev.kind];
    if (px) shake(px, ev.kind === 'fuse' ? 'main' : 'board');
    if (ev.kind === 'fuse' && !reduced) {
      // Cinematic beats: pieces collide, the fuse slams in.
      setTimeout(() => { audio.sfx('destroy'); shake(16, 'main'); }, 950);
      setTimeout(() => audio.sfx(stinger ?? 'fuse'), 1400);
      setTimeout(() => audio.sfx('overclock'), 1900);
    }
    // Rig Mastery passive stinger: your own passive plays your frame's stinger instead.
    const myStinger = ev.kind === 'passive' && ev.owner === 'p1' && props.looks?.passiveSfx ? RIG_LOOK[props.bot.rig]?.stinger : undefined;
    if ((ev.kind === 'passive' || ev.kind === 'rewind') && !reduced) setTimeout(() => (myStinger ? audio.stinger(myStinger) : audio.sfx('overclock')), 250);
    else if (myStinger) audio.stinger(myStinger);
    const attacker: PlayerId | null = !ev.owner ? null
      : ev.kind === 'destroy' || ev.kind === 'debuff' || ev.kind === 'disable' || ev.kind === 'stasis' ? opponent(ev.owner)
      : ev.kind === 'fuse' || ev.kind === 'collide' || ev.kind === 'detonate' || ev.kind === 'rewind' ? ev.owner : null;
    if (attacker) {
      setActing((a) => ({ who: attacker, n: (a?.n ?? 0) + 1 }));
      const rig = attacker === 'p1' ? props.bot.rig : rival.rig;
      setTimeout(() => audio.sfx(SIG_SFX[rig]), 380);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev]);
  useEffect(() => { if (!acting || paused) return; const id = setTimeout(() => setActing(null), 1400 * SPEED_X[speed]); return () => clearTimeout(id); }, [acting, paused, speed]);

  // ── Rival plans (hidden) and may Overclock at the start of each planning phase ──
  useEffect(() => {
    if (props.pvp || match.phase !== 'planning' || playback || recap) return;
    if (aiPlan.current.turn !== match.turn) {
      let plays: Play[], aiPurge: TileId | null = null;
      // The Rival may FLUSH first (hidden: it only changes its own hand); plan on the new hand.
      const f = tutorial ? null : aiFlush(match, 'p2');
      if (f) {
        const m2 = flushCard(match, 'p2', f);
        rec({ t: 'flush', p: 'p2', c: f });
        const t = chooseTurn(m2, 'p2', { samples: props.ai?.samples ?? 160, noise: props.ai?.noise ?? 0 });
        aiPlan.current = { turn: match.turn, plays: t.plays, purge: t.purge };
        setTimeLeft(TURN_SECONDS);
        setMatch(m2);
        return;
      }
      if (tutorial) {
        const used = new Set<string>();
        plays = (TUTORIAL_RIVAL[match.turn] ?? []).map(({ defId, tile }) => {
          const c = rival.hand.find((h) => h.defId === defId && !used.has(h.uid))!;
          used.add(c.uid);
          return { cardUid: c.uid, tile };
        });
      } else ({ plays, purge: aiPurge } = chooseTurn(match, 'p2', { samples: props.ai?.samples ?? 160, noise: props.ai?.noise ?? 0 }));
      aiPlan.current = { turn: match.turn, plays, purge: aiPurge };
      setTimeLeft(TURN_SECONDS);
    }
    if (!tutorial && aiRaiseChecked.current !== match.turn) {
      aiRaiseChecked.current = match.turn;
      if (aiWantsOverclock(match, 'p2', match.turn) && canOverclock(match, 'p2')) { rec({ t: 'oc', p: 'p2' }); setMatch(overclock(match, 'p2')); }
    }
  }, [match, playback, recap, setMatch, tutorial, rival.hand]);

  // ── Rival answers the player's Overclock ──
  useEffect(() => {
    if (props.pvp || match.phase !== 'overclock-response' || match.pendingRaiseBy !== 'p1') return;
    const id = setTimeout(() => {
      const accept = tutorial || aiAcceptsOverclock(match, 'p2');
      const next = answerOverclock(match, accept);
      rec({ t: 'ans', a: accept });
      setMatch(next);
      flash(accept ? `Rival accepts. Stakes now ${next.stakes}x` : 'Rival aborted!');
    }, 1100);
    return () => clearTimeout(id);
  }, [match, setMatch, flash, tutorial]);

  // ── Lock in ──
  const tutorialReady = !step || (step.do === 'lock' && step.turn === match.turn);
  function handCardDef(uid: string) { return me.hand.find((c) => c.uid === uid)?.defId; }
  // Tutorial: action steps finish themselves as soon as the player does the thing.
  useEffect(() => {
    if (!tutorial || !step || step.turn !== match.turn || playback) return;
    const has = (defId?: string, tile?: TileId) => plan.some((p) => handCardDef(p.cardUid) === defId && (tile == null || p.tile === tile));
    const done = step.do === 'select' ? (selected != null && handCardDef(selected) === step.card) || has(step.card)
      : step.do === 'place' ? has(step.card, step.tile)
      : step.do === 'overclock' ? match.stakes >= 2
      : step.do === 'open' ? inspect?.kind === 'card' && inspect.defId === step.card
      : step.do === 'flush' ? me.flushTurn === match.turn
      : step.do === 'open-tile' ? inspect?.kind === 'unit' && view.units[inspect.uid]?.tile === step.tile
      : step.do === 'uninstall' ? purge === step.tile : false;
    if (done) setStepIdx((i) => i + 1);
    // Closed the card viewer before pressing its button: go back to "open the card".
    else if ((step.do === 'flush' || step.do === 'uninstall') && !inspect) setStepIdx((i) => i - 1);
  });

  const lockIn = useCallback(() => {
    if (match.phase !== 'planning' || playback) return;
    if (tutorial && !tutorialReady) return;
    if (props.pvp) {
      if (lockedTurn === match.turn) return;
      setLockedTurn(match.turn);
      setSelected(null); setCryoFor(null); setInspect(null);
      audio.sfx('lock');
      void pvpSend('turn', { plays: plan.map((x) => ({ ...x })), u: purge }).then(() => pvpRefresh());
      return;
    }
    const u: Partial<Record<PlayerId, TileId>> = {};
    if (purge !== null) u.p1 = purge;
    if (aiPlan.current.purge !== null) u.p2 = aiPlan.current.purge;
    const res = resolveTurn(match, { p1: plan, p2: aiPlan.current.plays }, { purge: u });
    rec({ t: 'turn', p1: plan.map((x) => ({ ...x })), p2: aiPlan.current.plays.map((x) => ({ ...x })), ...(u.p1 || u.p2 ? { u } : {}) });
    fuseCount.current += res.events.filter((e) => e.kind === 'fuse' && e.owner === 'p1').length;
    setPlan([]); setSelected(null); setCryoFor(null); setInspect(null); setPurge(null);
    setPlayback({ before: match, after: res.state, events: withPayoffs(match, res.events), idx: 0 });
    audio.sfx('lock'); audio.sfx('reveal');
    setRevealFx((n) => n + 1);
    if (tutorial) setStepIdx((i) => i + 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, playback, plan, tutorial, tutorialReady, purge, lockedTurn]);

  // ── Live PvP: the shared action log drives the match ──
  const lsRef = useRef<Lockstep | null>(null);
  const seenActs = useRef(new Map<number, PvpAction>());
  const pbRef = useRef<Playback | null>(null);
  pbRef.current = playback;
  const [rivalIdle, setRivalIdle] = useState(0);
  const [pvpResult, setPvpResult] = useState<PvpMatch | null>(null);
  const [netNote, setNetNote] = useState<string | null>(null);
  async function pvpSend(kind: PvpKind, payload: Record<string, unknown> = {}) {
    if (!pvp) return;
    try { await pvpAct(pvp.id, kind, match.turn, payload); setNetNote(null); }
    catch (e) { setNetNote(`Connection problem: ${(e as Error).message}. Retrying…`); if (kind === 'turn') setLockedTurn(0); }
  }
  /** Apply what the log allows now; a resolved turn starts its playback. */
  const pvpPump = useCallback(() => {
    if (!pvp || !lsRef.current || pbRef.current) return;
    const r = lockStep(lsRef.current, [...seenActs.current.values()], pvp.seat);
    lsRef.current = r.ls;
    if (r.resolved) {
      const before = toView(r.resolved.before, pvp.seat), after = toView(r.resolved.after, pvp.seat);
      const events = eventsToView(r.resolved.events, pvp.seat);
      fuseCount.current += events.filter((e) => e.kind === 'fuse' && e.owner === 'p1').length;
      setPlan([]); setSelected(null); setCryoFor(null); setInspect(null); setPurge(null);
      setMatch(before);
      setPlayback({ before, after, events: withPayoffs(before, events), idx: 0 });
      audio.sfx('reveal');
      setRevealFx((n) => n + 1);
    } else if (r.changed) setMatch(toView(r.ls.canon, pvp.seat));
  }, [pvp, setMatch]);
  const pvpRefresh = useCallback(async () => {
    if (!pvp) return;
    for (const a of await allActions(pvp.id)) seenActs.current.set(a.seq, a);
    pvpPump();
  }, [pvp, pvpPump]);
  // Join (or rejoin after a reload): rebuild the match from the seed and every action so far, without playback.
  useEffect(() => {
    if (!pvp) return;
    let off = false;
    (async () => {
      let ls = startLockstep(createMatch(pvp.seed, pvp.p1, pvp.p2, undefined, undefined, true));
      const acts = await allActions(pvp.id).catch(() => [] as PvpAction[]);
      for (const a of acts) seenActs.current.set(a.seq, a);
      for (let i = 0; i < 20; i++) { const r = lockStep(ls, acts, pvp.seat); ls = r.ls; if (!r.resolved) break; }
      if (off) return;
      lsRef.current = ls;
      if (ls.turns[ls.canon.turn]?.[pvp.seat]) setLockedTurn(ls.canon.turn);
      setMatch(toView(ls.canon, pvp.seat));
      setPvpReady(true);
    })();
    return () => { off = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Poll the log while the match runs; keep our presence fresh and watch the Rival's.
  useEffect(() => {
    if (!pvp || !pvpReady || match.phase === 'ended') return;
    const a = setInterval(() => { void pvpRefresh().catch(() => setNetNote('Reconnecting…')); }, 1500);
    const b = setInterval(async () => {
      void pvpPing(pvp.id).catch(() => {});
      const m = await getMatch(pvp.id).catch(() => null);
      if (!m) return;
      const theirs = pvp.seat === 'p1' ? m.p2_seen : m.p1_seen;
      setRivalIdle(theirs ? Math.max(0, Math.round((Date.now() - Date.parse(theirs)) / 1000)) : 0);
      if (m.status === 'done' && m.winner === pvp.seat && lsRef.current && lsRef.current.canon.phase !== 'ended') {
        // The Rival left and we were awarded the match.
        lsRef.current = { ...lsRef.current, canon: disconnect(lsRef.current.canon, opponent(pvp.seat)) };
        setPvpResult(m);
        setMatch(toView(lsRef.current.canon, pvp.seat));
      }
    }, 10000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [pvp, pvpReady, match.phase, pvpRefresh]);
  // After each playback, apply what waited (the next turn's actions).
  useEffect(() => { if (pvp && !playback) pvpPump(); }, [pvp, playback, pvpPump]);
  async function pvpClaim() {
    if (!pvp || !lsRef.current) return;
    try {
      const m = await claimForfeit(pvp.id);
      if (m?.status === 'done' && m.winner === pvp.seat) {
        lsRef.current = { ...lsRef.current, canon: disconnect(lsRef.current.canon, opponent(pvp.seat)) };
        setPvpResult(m);
        setMatch(toView(lsRef.current.canon, pvp.seat));
      }
    } catch (e) { flash((e as Error).message); }
  }
  /** Report the result our engine reached, then wait for the rating to settle (both players must agree). */
  function pvpReport(canon: MatchState) {
    if (!pvp || !canon.result) return;
    const id = pvp.id;
    void (async () => {
      let m = await pvpReportApi(id, canon.result!.winner, canon.result!.scores).catch(() => null);
      for (let i = 0; i < 40 && (!m || m.status === 'active'); i++) {
        await new Promise((r) => setTimeout(r, 1500));
        m = await getMatch(id).catch(() => null);
      }
      if (m) setPvpResult(m);
    })();
  }

  // ── Turn timer (off in the tutorial) ──
  // Every turn gets a full clock, whoever the Rival is (PvP has no bot turn to reset it).
  // clockTurn says which turn timeLeft belongs to, so a clock that ran out last turn can't lock this one.
  const [clockTurn, setClockTurn] = useState(match.turn);
  useEffect(() => { setTimeLeft(TURN_SECONDS); setClockTurn(match.turn); }, [match.turn]);
  useEffect(() => {
    if (!planning || tutorial) return;
    const id = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(id);
  }, [planning, tutorial]);
  useEffect(() => { if (planning && !tutorial && clockTurn === match.turn && timeLeft <= 0) lockIn(); }, [timeLeft, planning, lockIn, tutorial, clockTurn, match.turn]);
  useEffect(() => { if (planning && !tutorial && timeLeft > 0 && timeLeft <= 5) audio.sfx('tick'); }, [timeLeft, planning, tutorial]);
  useEffect(() => { if (!revealFx) return; const id = setTimeout(() => setRevealFx(0), 1300); return () => clearTimeout(id); }, [revealFx]);

  // ── Resolution playback ──
  const finishPlayback = useCallback((pb: Playback) => {
    const after = scores(pb.after);
    setFeed((f) => [...f, { turn: pb.before.turn, events: pb.events, score: after }]);
    setMatch(pb.after);
    setPlayback(null);
    setPaused(false);
    // Between turns: stop and show what just happened, until the player taps on.
    if (!tutorial && recaps && pb.after.phase === 'planning') {
      setRecap({ turn: pb.before.turn, before: scores(pb.before), after, lines: pb.events.filter((e) => RECAP_KINDS.has(e.kind)) });
    }
  }, [setMatch, tutorial, recaps]);
  useEffect(() => {
    if (!playback || paused) return;
    const e = playback.events[playback.idx];
    const ms = (playback.idx === 0 ? 600 : 0) + dwellOf(e);
    if (!Number.isFinite(ms)) return;
    const id = setTimeout(advance, ms);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback, finishPlayback, paused, speed]);
  /** Back one step, to watch it again. */
  function back() {
    if (!playback || playback.idx === 0) return;
    let i = playback.idx - 1;
    while (i > 0 && playback.events[i].kind === 'step') i--;
    setPlayback({ ...playback, idx: i });
  }
  // Keyboard: → / Space next, ← back.
  useEffect(() => {
    if (!playback) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); advance(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });
  /** Next event now (tap on a cinematic or cut-in). */
  function advance() {
    if (!playback) return;
    if (playback.idx + 1 < playback.events.length) setPlayback({ ...playback, idx: playback.idx + 1 });
    else finishPlayback(playback);
  }
  const liveFeed: FeedTurn[] = playback ? [...feed, { turn: playback.before.turn, events: playback.events.slice(0, playback.idx + 1) }] : feed;

  // ── Report the result once ──
  useEffect(() => {
    if (match.phase === 'ended' && !playback && match.result && !finished.current) {
      finished.current = true;
      if (pvp && lsRef.current) pvpReport(lsRef.current.canon);
      const actions = pvp ? [...(lsRef.current?.log ?? [])] : [...moves.current];
      const rep = props.onFinish(match.result, fuseCount.current, props.replay ? { ...props.replay, actions } : undefined, match.telemetry, match.players.p2.rig);
      if (rep) setReport(rep);
    }
  }, [match, playback, props]);

  // ── Placement ──
  const handCard = (uid: string): Card | undefined => me.hand.find((c) => c.uid === uid);
  const tileFree = (t: TileId) => (t === purge || !match.tiles[t].unit) && !isLocked(match, t);
  function cryoTargets(tile: TileId, p: Play[] = plan) {
    return emptyAdjacent(match, tile).filter((t) => !isLocked(match, t) && !p.some((x) => x.tile === t));
  }
  function place(cardUid: string, tile: TileId) {
    const card = handCard(cardUid);
    if (!card || !planning) return;
    if (tutorial) {
      const nx = TUTORIAL_STEPS[stepIdx + 1];
      const target = step?.do === 'place' ? step : step?.do === 'select' && nx?.do === 'place' && nx.card === step.card ? nx : null;
      if (!target || step!.turn !== match.turn) { setSelected(null); return flash(step?.do === 'next' ? 'Read the tip, then press Next.' : 'Follow the tip in the bubble.'); }
      if (card.defId !== target.card) { setSelected(null); return flash(`Use ${moduleDef(target.card!).name} for this one.`); }
      if (tile !== target.tile) return flash(`Not that one: tap the glowing tile ${target.tile}.`);
    }
    if (!tileFree(tile)) return flash(isLocked(match, tile) ? 'That tile is frozen this turn.' : 'Tile occupied.');
    const others = plan.filter((p) => p.cardUid !== cardUid && p.tile !== tile);
    const cost = playCost(match, 'p1', others) + purgeCost + cardCost(match, card);
    if (cost > me.bandwidth) return flash(`Not enough Bandwidth (${cardCost(match, card)} needed, ${me.bandwidth - playCost(match, 'p1', others) - purgeCost} left).`);
    const next = [...others, { cardUid, tile }];
    setPlan(next);
    audio.sfx('place');
    setSelected(null);
    if (card.defId === 'cryo-spike' && cryoTargets(tile, next).length) setCryoFor(cardUid);
  }
  function onTile(t: TileId) {
    if (playback) return;
    if (cryoFor) {
      const pl = plan.find((p) => p.cardUid === cryoFor);
      if (pl && cryoTargets(pl.tile).includes(t)) {
        setPlan(plan.map((p) => (p.cardUid === cryoFor ? { ...p, target: t } : p)));
        setCryoFor(null);
        return;
      }
    }
    if (selected) return place(selected, t);
    const queued = plan.find((p) => p.tile === t);
    if (queued) {
      setPlan(plan.filter((p) => p !== queued));
      if (cryoFor === queued.cardUid) setCryoFor(null);
      return;
    }
    const u = unitAt(match, t);
    if (u && hiddenFrom(u, 'p1')) { setInspect(null); flash('A face-down card: you will see it when it flips.'); return; }
    setInspect(u ? { kind: 'unit', uid: u.uid } : null);
  }

  // ── Drag & drop (pointer events: mouse, touch and pen share one path) ──
  const tileUnder = (x: number, y: number): TileId | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-tile]') as HTMLElement | null;
    return el ? (Number(el.dataset.tile) as TileId) : null;
  };
  const onCardDown = (e: RPE, uid: string) => {
    if (!planning) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { uid, x0: e.clientX, y0: e.clientY, active: false };
  };
  const onCardMove = (e: RPE) => {
    const d = dragRef.current;
    if (!d) return;
    if (!d.active && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) d.active = true;
    if (d.active) { setDrag({ uid: d.uid, x: e.clientX, y: e.clientY }); setHoverTile(tileUnder(e.clientX, e.clientY)); }
  };
  const onCardUp = (e: RPE) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.active) {
      const t = tileUnder(e.clientX, e.clientY);
      setDrag(null); setHoverTile(null);
      if (t) place(d.uid, t);
    } else {
      pickCard(d.uid);
    }
  };

  /** Tap (or Enter) on a hand card. The tutorial only picks it up; real matches also open the card viewer. */
  function pickCard(uid: string) {
    const c = handCard(uid);
    audio.sfx('tap');
    if (!c) return;
    if (tutorial) {
      if ((step?.do === 'open' || step?.do === 'flush') && c.defId === step.card) { setInspect({ kind: 'card', defId: c.defId, uid }); return; }
      const want = step?.do === 'select' || step?.do === 'place' || step?.do === 'open' ? step.card : null;
      if (!want) return flash(step?.do === 'next' ? 'Read the tip, then press Next.' : 'Follow the tip in the bubble.');
      if (c.defId !== want) return flash(`Tap ${moduleDef(want).name}: it is the glowing card.`);
      setSelected(uid);
      return;
    }
    if (selected === uid) setSelected(null);
    else { setSelected(uid); setInspect({ kind: 'card', defId: c.defId, uid }); }
  }

  // ── FLUSH (hand → bottom of deck, draw the top card) and UNINSTALL (scrap your own Module) ──
  function doFlush(uid: string) {
    const c = handCard(uid);
    const why = canFlush(match, 'p1', uid, spent);
    if (!c || why) return flash(why ?? 'Pick a card in your hand.');
    if (pvp) {
      setSelected(null); setInspect(null);
      flash(`FLUSHING ${moduleDef(c.defId).name}…`);
      void pvpSend('flush', { c: uid }).then(() => pvpRefresh());
      return;
    }
    const next = flushCard(match, 'p1', uid, spent);
    rec({ t: 'flush', p: 'p1', c: uid });
    const got = next.players.p1.hand.find((h) => !me.hand.some((x) => x.uid === h.uid));
    setSelected(null); setInspect(null);
    setMatch(next);
    audio.sfx('deal');
    flash(`FLUSHED ${moduleDef(c.defId).name}${got ? `. Drew ${moduleDef(got.defId).name}` : ''}.`);
  }
  function togglePurge(tile: TileId) {
    if (purge === tile) {
      setPurge(null);
      setPlan(plan.filter((p) => p.tile !== tile));
      flash('UNINSTALL cancelled.');
    } else {
      const why = canUninstall(match, 'p1', tile);
      if (why) return flash(why);
      const before = purge;
      if (uninstallCost(match, 'p1') > me.bandwidth - (spent - purgeCost)) return flash('Not enough Bandwidth to UNINSTALL.');
      setPurge(tile);
      if (before !== null) setPlan(plan.filter((p) => p.tile !== before));
      audio.sfx('tap');
      flash(`Tile ${tile} will be cleared first at the reveal. You can place a card there now.`);
    }
    setInspect(null);
  }

  const planned = new Map(plan.map((p) => [p.tile, p]));
  const plannedCards = new Set(plan.map((p) => p.cardUid));
  const cryoSource = cryoFor ? plan.find((p) => p.cardUid === cryoFor) : null;
  const cryoOpts = cryoSource ? cryoTargets(cryoSource.tile) : [];
  const legalFor = selected || drag ? TILES.filter(tileFree) : [];
  const coachTiles = coach?.do === 'place' || coach?.do === 'open-tile' ? [coach.tile!] : [];
  const coachCards = coach?.do === 'select' || coach?.do === 'open' ? [coach.card!] : [];

  const result = match.phase === 'ended' && !playback ? match.result : null;
  // Master Chassis (Ascendant Solar-Prime): a finisher when you win at the Turn-5 scan.
  const finisher = !!result && !tutorial && result.winner === 'p1' && result.reason === 'score' && props.looks?.finisher === 'solar-prime';

  // ── Bot moods ──
  const diff = sc.p1 - sc.p2;
  const myMood: Mood = result ? (result.winner === 'p1' ? 'win' : result.winner === 'p2' ? 'lose' : 'happy')
    : ev ? eventMood(ev, 'p1')
    : drag || selected ? 'think'
    : diff >= 5 ? 'happy' : diff <= -5 ? 'worried' : 'idle';

  // ── Status HUD panels: the result, then what this step does to each side, then the standing ──
  const finalTurn = isFinalTurn(match);
  const moment = (side: PlayerId): 'hit' | 'fuse' | undefined =>
    !ev ? undefined : ev.kind === 'fuse' && ev.owner === side ? 'fuse' : eventMood(ev, side) === 'hurt' ? 'hit' : undefined;
  const outcome = (side: PlayerId) => !result ? undefined : result.winner === side ? 'win' as const : result.winner ? 'lose' as const : 'draw' as const;
  const myHud = hudState({ result: outcome('p1'), moment: moment('p1'), lead: diff, finalTurn, stakes: match.stakes });
  const rivalHud = hudState({ result: outcome('p2'), moment: moment('p2'), lead: -diff, finalTurn, stakes: match.stakes });

  // ── Adaptive music: arrangement follows the turn/stakes, harmony follows the score ──
  const section: Section = result ? (result.winner === 'p1' ? 'win' : result.winner === 'p2' ? 'lose' : 'menu')
    : isFinalTurn(match) || match.stakes >= 4 ? 'final' : match.turn >= 3 || match.stakes >= 2 ? 'mid' : 'early';
  useEffect(() => { audio.setSection(section); }, [section]);
  useEffect(() => { audio.setEdge(diff >= 4 ? 'bright' : diff <= -4 ? 'dark' : 'core'); }, [diff]);
  useEffect(() => () => audio.setSection('menu'), []);
  useEffect(() => { if (result) audio.sfx(result.winner === 'p1' ? 'win' : result.winner === 'p2' ? 'lose' : 'blocked'); }, [result]);

  // ── A payoff step right after this one: until it plays, those cards show their old Power ──
  const pending = playback && ev && !ev.payoff ? playback.events[playback.idx + 1]?.payoff : undefined;
  const pendingPow = useMemo(() => new Map((pending ?? []).map((c) => [c.uid, c.from])), [pending]);
  const pendingSum = useMemo(() => { const z = { p1: 0, p2: 0 }; for (const c of pending ?? []) z[c.owner] += c.to - c.from; return z; }, [pending]);
  const sourceTiles = ev?.payoff && playback ? (playback.events.slice(0, playback.idx).reverse().find((e) => !e.payoff)?.tiles ?? []) : [];
  // ── Power changes on the lit tiles, for floating numbers ──
  const deltas = useMemo(() => {
    const m = new Map<TileId, { d: number; from: number; to: number }>();
    if (!playback || !ev?.frame) return m;
    if (ev.payoff) { for (const c of ev.payoff) m.set(c.tile, { d: c.to - c.from, from: c.from, to: c.to }); return m; }
    let prev: MatchState = playback.before;
    for (let i = playback.idx - 1; i >= 0; i--) { const f = playback.events[i].frame; if (f) { prev = frameState(playback.before, f); break; } }
    for (const t of ev.tiles) {
      const a = unitAt(prev, t), b = unitAt(view, t);
      if (a && b && a.uid === b.uid) { const from = Math.max(0, power(prev, a)), to = Math.max(0, power(view, b)); if (to !== from) m.set(t, { d: to - from, from, to }); }
    }
    return m;
  }, [playback, ev, view]);
  // Score change caused by this step (shown as a chip next to each score).
  const scoreDelta = useMemo(() => {
    const z = { p1: 0, p2: 0 };
    if (!playback || !ev?.frame) return z;
    if (ev.payoff) { for (const c of ev.payoff) z[c.owner] += c.to - c.from; return z; }
    let prev: MatchState = playback.before;
    for (let i = playback.idx - 1; i >= 0; i--) { const f = playback.events[i].frame; if (f) { prev = frameState(playback.before, f); break; } }
    const a = scores(prev), b = scores(view);
    return { p1: b.p1 - a.p1 - pendingSum.p1, p2: b.p2 - a.p2 - pendingSum.p2 };
  }, [playback, ev, view, pendingSum]);
  // The event banner sits at the bottom of the board unless that would cover a counting Power.
  const hitTiles = deltas.size ? [...deltas.keys()] : ev?.tiles ?? [];
  const bannerTop = hitTiles.some((t) => t >= 7) && !hitTiles.some((t) => t <= 3);
  // ── Combat spotlight: dim the board, light the attacker and its targets ──
  const combat = playback && ev && !ev.payoff && COMBAT_KINDS.has(ev.kind) ? ev : null;
  const atkTile = combat ? (combat.kind === 'detonate' ? combat.tiles[0] : combat.from) : undefined;
  const targets = combat ? combat.tiles.filter((x) => x !== atkTile) : [];
  const duel = atkTile != null && targets.length > 0;
  const spotTiles: TileId[] = combat ? [...targets, ...(atkTile != null ? [atkTile] : [])] : playback && ev && !ev.payoff && SPOT_KINDS.has(ev.kind) ? ev.tiles : [];
  const lunge = useMemo(() => {
    if (!duel) return { x: 0, y: 0 };
    const a = tileXY(atkTile!), b = tileXY(targets[0]);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    return { x: (dx / len) * 24, y: (dy / len) * 24 };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duel, atkTile, targets.join()]);
  // The board just before this step: a card destroyed by this hit is still drawn until the impact.
  const prevView = useMemo(() => {
    if (!playback || !ev) return null;
    for (let i = playback.idx - 1; i >= 0; i--) { const f = playback.events[i].frame; if (f) return frameState(playback.before, f); }
    return playback.before;
  }, [playback, ev]);
  // Passive meters (Charge, Scrap) hold their old value while the passive's cut-in plays, then move with a pop.
  const [cutDone, setCutDone] = useState(true);
  useEffect(() => {
    if (ev?.kind !== 'passive' || ev.payoff || reduced) { setCutDone(true); return; }
    setCutDone(false);
    const id = setTimeout(() => setCutDone(true), CUTIN_MS);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback?.idx, ev]);
  const meterN = (p: PlayerId, k: 'charge' | 'scrapCharges' | 'kinetic') => (!cutDone && prevView ? prevView : view).players[p][k] ?? 0;
  const meterFx = (p: PlayerId, _k: 'charge' | 'scrapCharges' | 'kinetic'): MeterFx | undefined =>
    playback && cutDone && ev?.kind === 'passive' && ev.owner === p && ev.badge && !ev.tiles.length ? { badge: ev.badge } : undefined;
  const ownerAt = (t: TileId) => unitAt(view, t)?.owner ?? (prevView ? unitAt(prevView, t)?.owner : undefined);
  // Acting on its own side (a swap, a self-buff) is a move, not an attack: no red, no "attacks" tag.
  const friendly = duel && ownerAt(atkTile!) != null && targets.every((x) => ownerAt(x) === ownerAt(atkTile!));
  const hitClass = (k: GameEvent['kind']) => friendly && k !== 'buff' && k !== 'echo' ? 'swap' : (k === 'buff' || k === 'echo' ? 'heal' : k === 'blocked' ? 'guard' : k === 'stasis' || k === 'lock' || k === 'disable' ? 'freeze' : 'hurt');
  const ownerOfTile = (t: TileId) => unitAt(view, t)?.owner ?? (playback ? unitAt(playback.before, t)?.owner : undefined);
  // ── Afterimages (PARADOX-EDGE): ghosts on their tile until they strike. Not cards, they take no space. ──
  const ghosts = useMemo(() => {
    const m = new Map<TileId, { owner: PlayerId; ticks: number; power: number; when: string }>();
    // Before this turn's timers it strikes this turn at 1 tick; once they have run, whatever is left waits for next turn.
    if (!playback) { for (const q of match.queue ?? []) if (q.kind === 'afterimage') m.set(q.tile, { ...q, when: q.ticks <= 1 ? 'strikes end of this turn' : 'strikes end of next turn' }); return m; }
    const E = playback.events, i = playback.idx;
    const passed = (pred: (e: PEvent) => boolean) => E.slice(0, i + 1).some(pred);
    const timersDone = passed((e) => e.kind === 'step' && e.text === 'Timers');
    for (const q of playback.before.queue ?? []) {
      if (q.kind !== 'afterimage') continue;
      if (passed((e) => e.kind === 'detonate' && e.tiles[0] === q.tile && e.text.startsWith('Afterimage'))) continue;
      const later = (playback.after.queue ?? []).find((x) => x.id === q.id);
      m.set(q.tile, { ...q, ticks: timersDone && later ? later.ticks : q.ticks, when: timersDone || q.ticks > 1 ? 'strikes end of next turn' : 'strikes end of this turn' });
    }
    for (const q of playback.after.queue ?? []) {
      if (q.kind !== 'afterimage' || (playback.before.queue ?? []).some((x) => x.id === q.id)) continue;
      if (passed((e) => e.kind === 'timer' && e.tiles[0] === q.tile && e.text.startsWith('Afterimage left'))) m.set(q.tile, { ...q, ticks: timersDone ? q.ticks : q.ticks + 1, when: 'strikes end of next turn' });
    }
    return m;
  }, [playback, match.queue]);
  // ── Combo chain: a step and everything it sets off (its effects and the Power changes they cause) ──
  const chain = useMemo(() => {
    if (!playback || !ev || ev.kind === 'step') return null;
    const E = playback.events;
    let a = playback.idx;
    while (a > 0 && !ANCHOR.has(E[a].kind)) a--;
    if (E[a].kind === 'step') a++;
    let b = a + 1;
    while (b < E.length && !ANCHOR.has(E[b].kind)) b++;
    const links = E.slice(a, b);
    if (links.length < 2) return null;
    const head = links[0];
    const src = head.from ?? (head.kind === 'place' ? head.tiles[0] : undefined);
    const by = src != null ? (prevView ? unitAt(prevView, src) : undefined) ?? unitAt(view, src) : undefined;
    return { links, at: playback.idx - a, by: by ? describeDef(by.defId).name : null, byOwner: by?.owner ?? head.owner };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback, ev]);
  /** The card acting in this step, for the action plate. */
  const actor = useMemo(() => {
    if (!ev || ev.kind === 'step') return null;
    const t = ev.payoff ? ev.payoff[0].tile : atkTile ?? ev.tiles[0];
    if (t == null) return null;
    const u = unitAt(view, t) ?? (prevView ? unitAt(prevView, t) : undefined);
    return u ? { defId: u.defId, owner: u.owner } : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev, view, prevView, atkTile]);
  const plateOwner = actor?.owner ?? ev?.owner;
  // Counting: the attacker strikes, the hit lands, then the card's Power counts down, then the score.
  const hold = ev ? holdOf(ev) : 0;
  const tick: TickTiming = playback && !reduced ? { delay: ev?.kind === 'passive' && !ev.payoff ? CUTIN_MS + 300 : hold * (ev?.payoff ? 0.36 : duel ? 0.5 : 0.25), span: ev?.kind === 'passive' ? 1800 : hold * 0.3, paused } : { delay: 0, span: 0 };
  const myAct = acting?.who === 'p1' ? sigMove(props.bot.rig) : null;
  const rivalAct = acting?.who === 'p2' ? sigMove(rival.rig) : null;

  const inspectInfo = useMemo(() => {
    if (!inspect) return null;
    if (inspect.kind === 'card') return { ...describeDef(inspect.defId), lines: null as null | { label: string; amount: number }[], owner: null as string | null };
    const u = view.units[inspect.uid];
    if (!u) return null;
    const br = powerBreakdown(view, u);
    return { ...describeDef(u.defId), lines: br.lines, owner: u.owner === 'p1' ? 'Yours' : 'Rival' };
  }, [inspect, view]);

  const myBack = props.looks?.cardback ?? DEFAULT_BACK;
  // Priority Crown (Depth Engine v2): who resolves first this turn, shown while planning.
  const prio = match.depth && !result ? firstToResolve(match) : null;
  const crownWhy = (p: PlayerId) => prio?.why === 'anchor'
    ? `${p === 'p1' ? 'You resolve' : 'Rival resolves'} first: the other side has a Clock-Anchor.`
    : `${p === 'p1' ? 'You hold' : 'Rival holds'} the Priority Crown: more Power on the board (a seeded coin on Turn 1 and ties), so ${p === 'p1' ? 'your' : 'their'} On-Reveals go first in each step.`;
  const heapN = (p: PlayerId) => view.players[p].scrapHeap?.length ?? 0;
  const rivalBack = RIG_BACK[rival.rig] ?? DEFAULT_BACK;
  const backOf = (p: PlayerId) => (p === 'p1' ? myBack : rivalBack);
  // Cards that land face down at the reveal and flip one by one: tiles still to be placed this turn.
  const facedown = useMemo(() => {
    const m = new Map<TileId, PlayerId[]>();
    if (!playback) return m;
    let steps = 0;
    playback.events.forEach((e, i) => {
      if (e.kind === 'step') steps++;
      if (steps > 1 || i <= playback.idx || (e.kind !== 'place' && e.kind !== 'collide')) return;
      const t = e.tiles[0];
      if (t && !m.has(t)) m.set(t, e.kind === 'collide' ? ['p1', 'p2'] : [e.owner ?? 'p1']);
    });
    return m;
  }, [playback]);
  const byCost = (a: Card, b: Card) => moduleDef(a.defId).cost - moduleDef(b.defId).cost;
  const plannedPower = plan.reduce((n, p) => n + moduleDef(handCardDef(p.cardUid) ?? 'pulse-1').power, 0);
  const canAfford = me.hand.some((c) => !plannedCards.has(c.uid) && cardCost(match, c) <= bwLeft);
  const total = sc.p1 + sc.p2;
  const lead = leadText(sc.p1, sc.p2, match.turn === 1 && !total, lastTurn(match));
  const pickedDef = selected ? handCard(selected)?.defId : undefined;
  const hint = pickedDef ? `${moduleDef(pickedDef).name} picked: tap a glowing tile to play it, or tap the card again to put it back.`
    : match.turn === 1 && !plan.length
    ? `Turn 1: you have ${me.bandwidth} Bandwidth ◆. Tap a card that costs ${me.bandwidth} or less, then tap a tile. Its Power ⚡ adds to your score.`
    : plan.length && !canAfford ? `Planned +${plannedPower} Power. You're out of Bandwidth: press Lock in.`
    : plan.length ? `Planned +${plannedPower} Power. Add more if you have Bandwidth left, then Lock in.`
    : `Tap a card, then a tile. A card costs Bandwidth ◆ and adds its Power ⚡ to your score. Most Power after turn ${lastTurn(match)} wins.`;

  return (
    <TickCtx.Provider value={tick}>
    <main ref={mainRef} style={{ ['--hold' as string]: `${hold || 1500}ms` }} className={`match lv-${section} ${playback ? 'resolving' : ''} ${paused ? 'is-paused' : ''} ${tutorial ? 'tut' : ''} ${planning && !tutorial && timeLeft <= 10 ? 'hurry' : ''}`}>
      <Backdrop level={section} />
      <div className="col">
        <div className="col-a">
          <section className="turnbar mtop">
            <span className="turn">Turn {Math.min(match.turn, lastTurn(match))}<small>/{lastTurn(match)}</small></span>
            <span className="pips" aria-hidden="true">{Array.from({ length: lastTurn(match) }, (_, i) => i + 1).map((n) => <i key={n} className={n < match.turn ? 'done' : n === match.turn ? 'now' : ''} />)}</span>
            <div className="turnclock" aria-hidden="true"><i style={{ width: `${planning && !tutorial ? (timeLeft / TURN_SECONDS) * 100 : planning ? 100 : 0}%` }} /></div>
            <span className={`stakes s${match.stakes}`} title="Match stakes">{match.stakes}x</span>
            <button id="overclock" className={`oc ${coach?.do === 'overclock' && match.stakes < 2 ? 'glow' : ''}`}
              disabled={!planning || !canOverclock(match, 'p1') || (tutorial && coach?.do !== 'overclock')}
              onClick={() => { if (pvp) { flash('Overclock sent…'); void pvpSend('oc').then(() => pvpRefresh()); return; } rec({ t: 'oc', p: 'p1' }); setMatch(overclock(match, 'p1')); }} title="Double the stakes. Rival must accept or Abort.">
              Overclock
            </button>
            <button className="iconbtn" id="menu-btn" onClick={() => setSheet('menu')} aria-label="Match menu: how to play, your cards, speed, abort">☰</button>
          </section>

          <section className="scoreboard" aria-label={`Grid Power. You ${sc.p1}, Rival ${sc.p2}. ${lead}.`}>
            <div className="sb-side p1">
              <Hud rig={props.bot.rig} state={myHud} side="p1" act={!!myAct} label={props.bot.name} />
              <span className="sb-num"><small>{props.bot.name}</small><span className="sb-tags"><Crown on={prio?.first === 'p1'} why={crownWhy('p1')} /><HeapBtn n={heapN('p1')} who="Your" onOpen={() => setSheet('heap-p1')} /></span><b className="score p1"><TickNum v={sc.p1 - pendingSum.p1} lag={tick.span * 0.45} />{scoreDelta.p1 !== 0 && <i key={`d1${playback?.idx}`} className={`sb-delta ${scoreDelta.p1 > 0 ? 'up' : 'down'}`}>{scoreDelta.p1 > 0 ? '+' : '−'}{Math.abs(scoreDelta.p1)}</i>}</b>{me.rig === 'salvage' && <ScrapMeter n={meterN('p1', 'scrapCharges')} fx={meterFx('p1', 'scrapCharges')} />}{me.rig === 'zenith' && <ChargeMeter n={meterN('p1', 'charge')} fx={meterFx('p1', 'charge')} />}{me.rig === 'crux' && <KineticMeter n={meterN('p1', 'kinetic')} fx={meterFx('p1', 'kinetic')} />}</span>
            </div>
            <div className="sb-mid">
              <span className="sb-label"><i aria-hidden="true">⚡</i> Grid Power</span>
              <div className="tug" aria-hidden="true"><i style={{ width: `${total ? (sc.p1 / total) * 100 : 50}%` }} /></div>
              <span className={`sb-lead ${sc.p1 > sc.p2 ? 'p1' : sc.p2 > sc.p1 ? 'p2' : ''}`}>{lead}</span>
            </div>
            <div className="sb-side p2">
              <span className="sb-num"><small>Rival · {RIGS[rival.rig].name}</small><span className="sb-tags"><Crown on={prio?.first === 'p2'} why={crownWhy('p2')} /><HeapBtn n={heapN('p2')} who="Rival's" onOpen={() => setSheet('heap-p2')} /></span><b className="score p2"><TickNum v={sc.p2 - pendingSum.p2} lag={tick.span * 0.45} />{scoreDelta.p2 !== 0 && <i key={`d2${playback?.idx}`} className={`sb-delta ${scoreDelta.p2 > 0 ? 'up' : 'down'}`}>{scoreDelta.p2 > 0 ? '+' : '−'}{Math.abs(scoreDelta.p2)}</i>}</b>
                <span className="backs" aria-label={`${rival.hand.length} cards in hand`}>{rival.hand.map((c) => <CardBack key={c.uid} id={rivalBack} className="tiny" />)}</span>{rival.rig === 'salvage' && <ScrapMeter n={meterN('p2', 'scrapCharges')} fx={meterFx('p2', 'scrapCharges')} />}{rival.rig === 'zenith' && <ChargeMeter n={meterN('p2', 'charge')} fx={meterFx('p2', 'charge')} />}{rival.rig === 'crux' && <KineticMeter n={meterN('p2', 'kinetic')} fx={meterFx('p2', 'kinetic')} />}</span>
              <Hud rig={rival.rig} state={rivalHud} side="p2" act={!!rivalAct} label="Rival" />
            </div>
          </section>

          <section className="boardwrap" onClickCapture={playback ? (e) => { e.stopPropagation(); e.preventDefault(); advance(); } : undefined}>
            <div className={`board ${props.looks?.board ?? ''} oc${match.stakes} ${spotTiles.length && !reduced ? 'spot' : ''} ${duel ? 'duel' : ''}`} ref={boardRef} role="grid" aria-label="Cyber-Grid"
              style={duel ? { ['--lx' as string]: `${lunge.x}%`, ['--ly' as string]: `${lunge.y}%` } : undefined}>
              {TILES.map((t) => {
                const u = unitAt(view, t);
                const q = !playback ? planned.get(t) : undefined;
                const qd = q ? handCard(q.cardUid)?.defId : undefined;
                const lit = ev?.tiles.includes(t);
                const locked = view.tiles[t].lockedOnTurn !== null;
                const target = plan.some((p) => p.target === t);
                const cls = [
                  'tile', u ? `has ${u.owner}` : '', u?.kind === 'fuse' ? 'fused' : '', view.tiles[t].state ? `ts-${view.tiles[t].state!.kind}` : '', q ? 'queued' : '', !playback && purge === t ? 'purging' : '',
                  locked ? 'locked' : '', lit ? `lit ${ev?.kind}` : '', hoverTile === t ? 'hover' : '',
                  legalFor.includes(t) ? 'legal' : '', cryoOpts.includes(t) ? 'cryo-opt' : '', target ? 'cryo-target' : '',
                  inspect?.kind === 'unit' && u?.uid === inspect.uid ? 'inspected' : '',
                  coachTiles.includes(t) && !q ? 'coach' : '',
                  sourceTiles.includes(t) && !ev?.tiles.includes(t) ? 'source' : '', lit && ev?.payoff ? `payoff ${ev.beneficiary}` : '',
                  spotTiles.includes(t) ? 'inspot' : '', duel && t === atkTile ? 'atk' : '', combat && targets.includes(t) ? `tgt ${hitClass(combat.kind)}` : '',
                ].join(' ');
                const tagOwner = spotTiles.includes(t) || (ev?.payoff && lit) ? (ev?.kind === 'collide' ? undefined : ownerOfTile(t) ?? (prevView ? unitAt(prevView, t)?.owner : undefined) ?? ev?.owner) : undefined;
                return (
                  <button key={t} data-tile={t} className={`${cls} ${arming ? 'pinnable' : ''}`} onClick={() => (arming ? pinEmote(t) : onTile(t))}
                    aria-label={`Tile ${t}${!playback && purge === t ? ': to be uninstalled' : ''}${u ? `: ${u.owner === 'p1' ? 'your' : 'rival'} ${hiddenFrom(u, 'p1') ? 'face-down card' : describeDef(u.defId).name}${marks.has(u.uid) ? ', MARKED' : ''}` : q && qd ? `: queued ${moduleDef(qd).name}` : locked ? ': frozen' : ': empty'}${view.tiles[t].state ? `, ${view.tiles[t].state!.kind}` : ''}`}
                    title={view.tiles[t].state ? TILE_TIP[view.tiles[t].state!.kind](view.tiles[t].state!) : undefined}
>
                    <span className="tnum">{t}</span>
                    {u && marks.has(u.uid) && <span className={`mark-ret by-${marks.get(u.uid)}`} title={`MARKED by ${marks.get(u.uid) === 'p1' ? 'you' : 'the Rival'}: LOBO-13's Iai-Sheath, PHANTOM-WOLF and Hunt bonus aim here`} aria-hidden="true"><i /><b>MARKED</b></span>}
                    {u && isSheathed(view, u) && <span className={`lobo-chip sheath ${u.owner}`} title="SHEATHED: strikes the MARKED enemy in the Quick step of the next turn">⚔ {u.sheathTurn === view.turn ? 'Strike' : 'Sheathed'}</span>}
                    {u && isUntargetable(view, u) && <span className={`lobo-chip cloak ${u.owner}`} title="UNTARGETABLE: single-target enemy effects skip it until the end of next turn">◌ Cloak</span>}
                    {u?.fractured && <span className="crux-crack" title="FRACTURED: it survived a hit below its printed Power. Back to full Power clears it." aria-hidden="true" />}
                    {u && isGlitched(view, u) && <span className={`glitch-chip ${u.owner}`} title={u.glitchUntil! >= GLITCH_FOREVER ? 'GLITCH: its Ongoing effect is off until it leaves the grid' : 'GLITCH: its Ongoing effect is off until the end of next turn'}>⌁ {u.glitchUntil! >= GLITCH_FOREVER ? 'GLITCH' : 'GLITCH 1T'}</span>}
                    {view.tiles[t].state && <span className={`tstate ${view.tiles[t].state!.kind} ${view.tiles[t].state!.owner ?? ''}`} aria-hidden="true">{tileBadge(view.tiles[t].state!)}</span>}
                    {view.tiles[t].state?.kind === 'ignited' && <span className="embers" aria-hidden="true"><i /><i /><i /><i /></span>}
                    {tagOwner && <span key={`wt${playback?.idx}`} className={`whotag ${tagOwner} ${t === atkTile && duel && !friendly ? 'atk' : ''}`}>{tagOwner === 'p1' ? '● ' : '◆ '}{t === atkTile && duel ? (friendly ? (tagOwner === 'p1' ? 'Your move' : "Rival's move") : tagOwner === 'p1' ? 'Your attack' : 'Rival attacks') : ev?.payoff ? (tagOwner === 'p1' ? 'Your combo' : 'Rival combo') : tagOwner === 'p1' ? 'Yours' : 'Rival'}</span>}
                    {ev?.kind === 'passive' && !ev.payoff && lit && ev.badge && <span key={`pb${playback?.idx}`} className={`passtag ${ev.owner ?? ''}`}>★ {ev.badge}</span>}
                    {ev?.kind === 'passive' && !ev.payoff && lit && u && !ev.badge && (() => {
                      const label = ev.text.split(':')[0];
                      const amt = powerBreakdown(view, u).lines.filter((l) => l.label === label).reduce((a, l) => a + l.amount, 0);
                      return amt ? <span key={`pt${playback?.idx}`} className={`passtag ${u.owner}`}>★ {label} +{amt}</span> : null;
                    })()}
                    {sourceTiles.includes(t) && !ev?.tiles.includes(t) && unitAt(view, t) && <span key={`st${playback?.idx}`} className={`whotag src ${unitAt(view, t)!.owner}`}>⚡ Caused it</span>}
                    {duel && combat && targets.includes(t) && <span key={`hx${playback?.idx}`} className={`hitfx ${hitClass(combat.kind)} ${ownerAt(t) ?? ''}`} aria-hidden="true"><b className={`ret ${ownerAt(atkTile!) ?? ''}`} /><i /><i /><i /></span>}
                    {u && <span className={`unit ${lit && ev?.kind === 'place' ? 'flipin' : ''} ${hiddenFrom(u, 'p1') ? 'fd' : ''}`}><UnitFace s={view} u={u} hold={pendingPow.get(u.uid)} back={backOf(u.owner)} /></span>}
                    {!u && duel && combat?.kind === 'destroy' && targets.includes(t) && prevView && unitAt(prevView, t) && (
                      <span className="unit doomed" key={`dm${playback?.idx}`}><UnitFace s={prevView} u={unitAt(prevView, t)!} /></span>
                    )}
                    {u && lit && ev?.kind === 'place' && <span className="flipout" key={`fo${playback?.idx}`}><CardBack id={backOf(u.owner)} /></span>}
                    {!u && facedown.has(t) && <span className={`fdown n${facedown.get(t)!.length}`}>{facedown.get(t)!.map((p) => <CardBack key={p} id={backOf(p)} className={p} />)}</span>}
                    {ghosts.has(t) && (() => { const g = ghosts.get(t)!; return u
                      ? <span className={`ghostchip ${g.owner}`} title={`Afterimage: ${g.when}, -${g.power} Power`}>👻 ⧗{g.ticks} · −{g.power}</span>
                      : <span className={`ghostcard ${g.owner}`} aria-label={`${g.owner === 'p1' ? 'Your' : "Rival's"} afterimage: ${g.when} for -${g.power} Power. Not a card: you can still play here.`}>
                          <span className="gc-pic"><CardPic id="paradox-edge" size={40} /></span>
                          <b>Afterimage</b>
                          <small>⧗ {g.when}</small>
                          <em>−{g.power} Power</em>
                        </span>; })()}
                    {!playback && purge === t && <span className="purgetag" aria-hidden="true">♻ Uninstall</span>}
                    {(!u || (!playback && purge === t)) && q && qd && <span className="qcard"><CardPic id={qd} size={26} /><span>{moduleDef(qd).name}</span><b>{moduleDef(qd).power}</b></span>}
                    {!u && !q && (locked || target) && <span className="ice"><Glyph id="cryo-spike" size={34} /></span>}
                    {pins.filter((p) => p.tile === t).map((p) => {
                      const e = emoteById(p.id);
                      return e && <img key={p.n} className={`pin-sticker ${e.animated ? 'anim' : ''}`} src={e.src} alt={e.name} title={e.name} />;
                    })}
                    {lit && ev && (
                      <span className={`tfx ${ev.kind} ${ownerAt(t) ?? ev.owner ?? ''} ${hitFx(u?.defId) ? (props.looks?.hitFx === 'hitfx.crimson-arcs' ? 'hv-crimson' : 'hv-mastery') : ''}`} key={`fx${playback?.idx}`} aria-hidden="true"
                        style={hitFx(u?.defId) && hitFxDef ? { ['--hv' as string]: hitFxDef.emitter.arcColor } : undefined}>
                        <i className="ring" /><i className="ring r2" />
                        {hitFx(u?.defId) && <SparkBurst cfg={hitFxDef!.emitter} seed={(playback?.idx ?? 0) * 10 + t} />}
                        {(ev.kind === 'destroy' || ev.kind === 'collide' || ev.kind === 'fuse' || ev.kind === 'place') &&
                          Array.from({ length: 8 }, (_, k) => <i key={k} className="shard" style={{ ['--a' as string]: `${k * 45 + 20}deg` }} />)}
                        {deltas.has(t) && (() => { const dl = deltas.get(t)!; return (
                          <span className={`float ${dl.d > 0 ? 'up' : 'down'} ${ownerAt(t) ?? ''}`}><b>{dl.d > 0 ? '▲+' : '▼−'}{Math.abs(dl.d)}</b><small>{ownerAt(t) === 'p2' ? 'Rival ' : 'Yours '}{dl.from} → {dl.to}</small></span>
                        ); })()}
                      </span>
                    )}
                  </button>
                );
              })}
              {props.looks?.trim && TRIM_SRC[props.looks.trim] && <img className="trim-rail" src={TRIM_SRC[props.looks.trim]} alt="" aria-hidden="true" />}
              {duel && combat && (
                <svg className={`atkbeam ${hitClass(combat.kind)} ${ownerAt(atkTile!) ?? ''}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" key={`ab${playback?.idx}`}>
                  {targets.map((x) => <line key={x} pathLength={100} x1={tileXY(atkTile!).x} y1={tileXY(atkTile!).y} x2={tileXY(x).x} y2={tileXY(x).y} />)}
                </svg>
              )}
              {ev?.kind === 'fuse' && ev.tiles.length > 1 && (
                <svg className="beam" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" key={`beam${playback?.idx}`}>
                  <polyline pathLength={100} points={ev.tiles.map((t) => `${tileXY(t).x},${tileXY(t).y}`).join(' ')} />
                  <polyline pathLength={100} className="core" points={ev.tiles.map((t) => `${tileXY(t).x},${tileXY(t).y}`).join(' ')} />
                </svg>
              )}
            </div>
            {ev && ev.kind !== 'fuse' && ev.kind !== 'passive' && ev.kind !== 'rewind' && (
              <div key={`bn${playback?.idx}`} onClick={playback ? advance : undefined} className={`banner plate ${ev.kind} ${plateOwner ?? ''} ${bannerTop ? 'at-top' : ''}`} aria-live="polite">
                {ev.kind !== 'step' && ev.kind !== 'collide' && plateOwner && <span className={`pl-who ${plateOwner}`}>{plateOwner === 'p1' ? '● You' : '◆ Rival'}</span>}
                {actor && ev.kind !== 'collide' && <span className="pl-pic"><CardPic id={actor.defId} size={30} /></span>}
                {ev.kind !== 'step' && <span className="pl-next">{speed === 'step' || paused ? 'Tap ▸' : 'Tap to skip ▸'}{speed !== 'step' && !paused && <i className="pl-timer" style={{ ['--dwell' as string]: `${dwellOf(ev)}ms` }} />}</span>}
                <span className="pl-text">{ev.payoff && <small className={`pl-combo ${ev.payoff[0].owner}`}>⛓ {ev.payoff[0].owner === 'p1' ? 'Your combo' : 'Rival combo'}</small>}{ev.text}{ev.payoff && <em>{ev.payoff[0].from} → {ev.payoff[0].to} · {ev.payoff[0].why}</em>}</span>
              </div>
            )}
            {chain && (
              <div className={`chainbar ${chain.byOwner ?? ''} ${bannerTop ? 'at-bottom' : ''}`} key={`cb${chain.links[0].text}${chain.links.length}`} aria-label={`Combo: step ${chain.at + 1} of ${chain.links.length}`}>
                <b>⛓ Combo {chain.at + 1}/{chain.links.length}</b>
                {chain.links.map((l, k) => {
                  const o = l.payoff ? l.payoff[0].owner : l.owner;
                  const sign = l.payoff ? (l.payoff[0].to > l.payoff[0].from ? '▲' : '▼') : l.kind === 'destroy' ? '✖' : l.kind === 'buff' || l.kind === 'echo' ? '▲' : l.kind === 'debuff' ? '▼' : l.kind === 'blocked' ? '⛨' : l.kind === 'stasis' || l.kind === 'lock' || l.kind === 'disable' ? '❄' : l.kind === 'place' ? '⬇' : '•';
                  return <i key={k} className={`cl ${o ?? ''} ${k < chain.at ? 'done' : k === chain.at ? 'now' : ''}`} title={l.text}>{sign}</i>;
                })}
              </div>
            )}
            {revealFx > 0 && <div className="revealfx" key={`rv${revealFx}`} aria-hidden="true"><span>REVEAL</span></div>}
            {recap && (
              <div className="recap" role="dialog" aria-labelledby="rc-title">
                <h2 id="rc-title">Turn {recap.turn} recap</h2>
                <div className="rc-score">
                  <span className="p1"><small>You</small><b>{recap.after.p1}</b><em>{signed(recap.after.p1 - recap.before.p1)} this turn</em></span>
                  <span className="p2"><small>Rival</small><b>{recap.after.p2}</b><em>{signed(recap.after.p2 - recap.before.p2)} this turn</em></span>
                </div>
                <ul className="rc-lines">
                  {recap.lines.slice(0, 6).map((e, i) => <li key={i} className={e.owner ?? ''}>{e.text}</li>)}
                  {!recap.lines.length && <li>Nobody played a Module this turn.</li>}
                </ul>
                {recap.lines.length > 6 && <button type="button" className="linkbtn" onClick={() => setSheet('feed')}>See all {recap.lines.length} in the feed</button>}
                <p className="rc-lead"><b>{leadText(recap.after.p1, recap.after.p2)}.</b> {lastTurn(match) - recap.turn === 1 ? 'Final turn next: everything is on the line.' : `${lastTurn(match) - recap.turn} turns left.`}</p>
                <button type="button" className="primary" id="recap-next" autoFocus onClick={() => setRecap(null)}>{recap.turn + 1 >= lastTurn(match) ? 'Play the final turn' : `Plan turn ${recap.turn + 1}`}</button>
                <button type="button" className="linkbtn rc-off" id="recap-off" onClick={() => { setBattlePrefs({ recaps: false }); setRecap(null); flash('Turn recaps off. Turn them back on in the ☰ menu.'); }}>Don't show recaps</button>
              </div>
            )}
            {emoteOpen && planning && (
              <div className="emotewheel" role="menu" aria-label="Grid stickers" onClick={() => setEmoteOpen(false)}>
                <div className="ew-ring" onClick={(e) => e.stopPropagation()}>
                  {emotes.map((e, i) => (
                    <button key={e.id} role="menuitem" id={`em-${e.id.slice(6)}`} className={`ew-item ${e.animated ? 'anim' : ''}`} title={e.name} aria-label={e.name}
                      style={{ ['--a' as string]: `${(i / emotes.length) * 360 - 90}deg` }} onClick={() => pickEmote(e.id)}>
                      <img src={e.src} alt="" /><small>{e.name}</small>
                    </button>
                  ))}
                  <button className="ew-hub" aria-label="Close stickers" onClick={() => setEmoteOpen(false)}>✕</button>
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="col-b">

          {/* Phones held sideways: the live feed fills the free space above your bot (CSS shows it only there) */}
          {!tutorial && (
            <aside className="minifeed" aria-label="Live feed">
              <button type="button" className="mf-head" id="minifeed-open" onClick={() => setSheet('feed')} aria-label="Open the live feed">
                <span>Live feed</span><span className="mf-more" aria-hidden="true">⤢</span>
              </button>
              <div className="mf-body"><Feed turns={liveFeed} live={!!playback} /></div>
            </aside>
          )}

          <section className={`inspect info ${ev ? 'live' : ''}`} aria-live="polite">
            {ev ? (
              <p className={`narrate ${ev.kind} ${ev.owner ?? ''}`} key={`n${playback?.idx}`}>{ev.kind === 'step' ? <b>{ev.text}</b> : ev.detail ?? ev.text}</p>
            ) : arming ? (
              <span className="emote-ask"><img src={emoteById(arming)?.src} alt="" /> Tap a tile to pin {emoteById(arming)?.name}. <button className="linkbtn" onClick={() => setArming(null)}>Cancel</button></span>
            ) : cryoFor ? (
              <span className="cryo-ask">Tap a glowing tile to freeze it next turn. <button className="ghostbtn" onClick={() => setCryoFor(null)}>Random</button></span>
            ) : recap ? (
              <span className="dim">Read the recap, then plan your next turn.</span>
            ) : tutorial ? (
              <span className="dim">{playback ? '' : 'Follow the bubble.'}</span>
            ) : (
              <span className="hint">{hint}</span>
            )}
          </section>

          {(plan.length > 0 || (!tutorial && emotes.length > 0)) && (
            <div className="handbar">
              {plan.length > 0 && <span className="proj">+{plannedPower} ⚡ planned</span>}
              {!tutorial && emotes.length > 0 && <button className={`iconbtn emotebtn ${arming ? 'on' : ''}`} id="emote-btn" aria-label="Grid stickers" aria-expanded={emoteOpen}
                disabled={!planning} title={planning ? 'Pin a sticker on a tile' : 'Stickers: during your turn'} onClick={() => { setArming(null); setEmoteOpen((o) => !o); }}>☺</button>}
            </div>
          )}

          <section className="hand" aria-label="Your hand">
            {me.hand.map((c, i) => (
              <button key={c.uid} style={{ ['--i' as string]: i }} className={`card ${selected === c.uid ? 'sel' : ''} ${plannedCards.has(c.uid) ? 'used' : ''} ${cardCost(match, c) > bwLeft && !plannedCards.has(c.uid) ? 'pricey' : ''} ${cardCost(match, c) < moduleDef(c.defId).cost ? 'discount' : ''} ${coachCards.includes(c.defId) && !plannedCards.has(c.uid) ? 'coach' : ''}`}
                data-def={c.defId} onPointerDown={(e) => onCardDown(e, c.uid)} onPointerMove={onCardMove} onPointerUp={onCardUp}
                onPointerCancel={() => { dragRef.current = null; setDrag(null); setHoverTile(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickCard(c.uid); } }}
                disabled={plannedCards.has(c.uid)} aria-label={`${moduleDef(c.defId).name}, cost ${cardCost(match, c)}, power ${moduleDef(c.defId).power}`}>
                <CardFace defId={c.defId} />
                {cardCost(match, c) < moduleDef(c.defId).cost && <span className="disc-tag" title="Bounced by Ghost-Buffer: 1 cheaper this turn">◆{cardCost(match, c)} now</span>}
                {c.echoed && <span className="echoed" title="Echoed: cannot Chain-Fuse">Echo</span>}
                {planning && cardCost(match, c) > bwLeft && !plannedCards.has(c.uid) && <span className="need" aria-hidden="true">Needs ◆{cardCost(match, c)}</span>}
              </button>
            ))}
            {!me.hand.length && <span className="dim">Hand empty</span>}
          </section>

          <section className={`actions ${playback ? 'playing' : ''}`}>
            {tutorial
              ? <button className="ghostbtn abortbtn" id="tut-exit" onClick={props.onExit}>Exit</button>
              : !playback && <button className="ghostbtn abortbtn" id="quit" onClick={() => setSheet('quit')} disabled={match.phase === 'ended'}>Abort</button>}
            {playback ? (
              <>
                <button className="ghostbtn" id="back" onClick={back} disabled={playback.idx === 0} aria-label="Back one step">◀</button>
                {speed !== 'step' && <button className="ghostbtn" id="pause" aria-pressed={paused} onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Play' : 'Pause'}>{paused ? '▶' : '❚❚'}</button>}
                <button className="primary nextbtn" id="next" onClick={advance}>Next ▶</button>
                <button className="ghostbtn" id="skip" onClick={() => finishPlayback(playback)}>Skip turn</button>
              </>
            ) : (
              <>
                <span className="bwband" aria-hidden="true" />
                <span className={`bworb ${bwLeft === 0 ? 'empty' : ''}`} role="img" aria-label={`Bandwidth: ${bwLeft} of ${me.bandwidth} left to spend`} title="Bandwidth left to spend this turn">
                  <b>{bwLeft}</b><small>of {me.bandwidth} ◆</small>
                </span>
                <button className={`primary lockbtn ${plan.length && planning ? 'armed' : ''} ${pvpWaiting ? 'waiting' : ''}`} id="lock" onClick={lockIn} disabled={!planning || (tutorial && !tutorialReady)}>
                  <span>{pvpWaiting ? 'Locked in' : 'Lock in'}</span>{planning && !tutorial && <small>{Math.max(0, timeLeft)}s</small>}{pvpWaiting && <small>waiting…</small>}
                </button>
              </>
            )}
          </section>
        </div>
      </div>

      <aside className="side">
        <h2>Live feed</h2>
        <Feed turns={liveFeed} live={!!playback} />
      </aside>
      {ev?.kind === 'fuse' && !reduced && <FuseCine key={`fc${playback?.idx}`} hold={holdMs('fuse')} ev={ev} rig={ev.owner === 'p2' ? rival.rig : props.bot.rig} skin={props.looks?.skin} onDone={advance} />}
      {ev?.kind === 'fuse' && ev.owner === 'p1' && !tutorial && ev.fuseId && regItem(props.looks?.ultFx)?.targetModuleId === ev.fuseId && (
        <UltFinisher key={`uf${playback?.idx}`} rig={props.bot.rig} delay={reduced ? 0 : 1300} />
      )}
      {(ev?.kind === 'passive' || ev?.kind === 'rewind') && <CutIn key={`ci${playback?.idx}`} hold={ev.kind === 'passive' ? CUTIN_MS : holdMs(ev.kind)} ev={ev} rig={ev.owner === 'p2' ? rival.rig : props.bot.rig} skin={props.looks?.skin} onDone={advance} />}

      {inspect && inspectInfo && (() => {
        const hc = inspect.kind === 'card' && inspect.uid ? handCard(inspect.uid) : undefined;
        const cost = hc ? cardCost(match, hc) : 0;
        const left = bwLeft + (hc && plannedCards.has(hc.uid) ? cost : 0);
        const close = () => { if (hc && selected === hc.uid) setSelected(null); setInspect(null); };
        const defId = inspect.kind === 'card' ? inspect.defId : view.units[inspect.uid]?.defId;
        if (!defId) return null;
        const u = inspect.kind === 'unit' ? view.units[inspect.uid] : undefined;
        const fc = hc ? flushCost(match, 'p1', hc.uid) : 0;
        const fWhy = hc ? canFlush(match, 'p1', hc.uid, spent) : null;
        const tutFlush = tutorial && coach?.do === 'flush' && hc?.defId === coach.card;
        const flushAlt = hc && planning && (!tutorial || tutFlush) && !plannedCards.has(hc.uid) ? {
          label: fc ? 'FLUSH ◆1' : 'FLUSH · free',
          disabled: !!fWhy,
          note: fWhy ?? `FLUSH: to the bottom of your deck, draw the top card${fc ? '' : ' (first one free)'}. One per turn.`,
          onClick: () => doFlush(hc.uid),
        } : undefined;
        const mineOnGrid = u && u.owner === 'p1' && planning && (!tutorial || (coach?.do === 'uninstall' && u.tile === coach.tile)) && !playback;
        const uWhy = mineOnGrid ? canUninstall(match, 'p1', u.tile) : null;
        const uc = mineOnGrid ? uninstallCost(match, 'p1') : 0;
        const purgeAct = mineOnGrid ? (purge === u.tile ? {
          label: 'Keep it', note: 'Cancels the UNINSTALL. A card you queued on this tile is taken back.', onClick: () => togglePurge(u.tile),
        } : {
          label: uc ? 'UNINSTALL ◆1' : 'UNINSTALL · free',
          disabled: !!uWhy || uc > bwLeft + (purge !== null ? purgeCost : 0),
          note: uWhy ?? `UNINSTALL: scrapped for good; the tile is free for a card this turn.${uc ? '' : ' Your first one is free.'}`,
          onClick: () => togglePurge(u.tile),
        }) : undefined;
        return (
          <BattleCardView defId={defId} owner={inspectInfo.owner} onClose={close}
            power={u ? Math.max(0, power(view, u)) : undefined} lines={inspectInfo.lines}
            alt={flushAlt}
            action={purgeAct ?? (hc && planning && !tutFlush && !plannedCards.has(hc.uid) ? {
              label: cost > left ? `Needs ◆${cost}` : 'Place it',
              disabled: cost > left,
              note: cost > left ? `You have ${left} Bandwidth left this turn. It costs ${cost}.` : 'Then tap a glowing tile on the grid.',
              onClick: () => { setInspect(null); audio.sfx('tap'); },
            } : undefined)} />
        );
      })()}

      {drag && handCard(drag.uid) && (
        <div className="card dragghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true"><CardFace defId={handCard(drag.uid)!.defId} /></div>
      )}
      {coach && turnFx === null && !searching && (!inspect || coach.do === 'flush' || coach.do === 'uninstall') && (
        <TutorialCoach step={coach} idx={stepIdx} scores={{ you: sc.p1, rival: sc.p2 }} waiting={match.phase === 'overclock-response'}
          onNext={() => setStepIdx((i) => i + 1)} onSkip={props.onExit} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}

      {turnFx !== null && !result && (
        <div className={`turnfx ${turnFx >= lastTurn(match) ? 'final' : ''}`} key={`t${turnFx}`} aria-hidden="true">
          <span>{turnFx >= lastTurn(match) ? 'Final turn' : `Turn ${turnFx}`}</span>
          <small>{turnFx >= lastTurn(match) ? 'Everything on the line' : turnFx === 1 ? 'Deploy your Modules' : 'Plan your moves'}</small>
        </div>
      )}
      {ocFx && (
        <div className={`ocfx ${ocFx.by}`} aria-hidden="true"><span>Overclock</span><b>{ocFx.stakes}x</b></div>
      )}
      {!searching && vsUp && (
        <VsSplash name={props.bot.name} rig={props.bot.rig} looks={props.looks} rivalName={pvp?.rivalName ?? 'Rival'} rivalRig={rival.rig} modeLabel={props.rivalLabel ?? props.modeLabel} onDone={() => setVsUp(false)} />
      )}
      {searching && (
        <Matchmaking name={props.bot.name} rig={props.bot.rig} looks={props.looks} modeLabel={props.rivalLabel ?? props.modeLabel} rivalRig={rival.rig} rivalBack={rivalBack} onDone={() => setSearching(false)} />
      )}

      {sheet === 'menu' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mm-title" onClick={() => setSheet(null)}>
          <div className="sheet matchmenu" onClick={(e) => e.stopPropagation()}>
            <h2 id="mm-title">{tutorial ? 'Training' : props.rivalLabel ?? props.modeLabel}</h2>
            <div className="mm-speed" role="radiogroup" aria-label="Battle speed">
              <span>Battle speed</span>
              {SPEEDS.map((v) => (
                <button key={v} type="button" role="radio" aria-checked={speed === v} id={`speed-${v}`} className={`chip ${speed === v ? 'on' : ''}`} onClick={() => setSpeed(v)}>{SPEED_NAME[v]}</button>
              ))}
            </div>
            <label className="toggle mm-recaps"><span>Turn recaps<small>A summary after each turn</small></span>
              <input type="checkbox" id="recaps-toggle" checked={recaps} onChange={(e) => setBattlePrefs({ recaps: e.target.checked })} /></label>
            <div className="row"><span className="dim">Sound</span><SoundToggles /></div>
            <button className="ghostbtn" id="menu-feed" onClick={() => setSheet('feed')}>Live feed</button>
            <button className="ghostbtn" id="help" onClick={() => setSheet('help')}>How to play</button>
            <button className="ghostbtn" id="deck" onClick={() => setSheet('deck')}>Your cards · {me.deck.length} left in deck</button>
            <button className="primary" onClick={() => setSheet(null)} autoFocus>Back to the match</button>
          </div>
        </div>
      )}

      {sheet === 'deck' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dk-title" onClick={() => setSheet(null)}>
          <div className="sheet wide" onClick={(e) => e.stopPropagation()}>
            <h2 id="dk-title">Your cards</h2>
            {([['In hand', me.hand], ['Still in deck (order hidden)', me.deck.slice().sort(byCost)], ['Discarded', me.discard]] as [string, Card[]][]).map(([label, list]) => (
              <section key={label}>
                <h3>{label} <span className="dim">{list.length}</span></h3>
                <div className="minirow">{list.length ? list.map((c) => <span key={c.uid} className="card mini"><CardFace defId={c.defId} /></span>) : <span className="dim">None</span>}</div>
              </section>
            ))}
            <div className="row"><button className="primary" onClick={() => setSheet(null)} autoFocus>Close</button></div>
          </div>
        </div>
      )}

      {(sheet === 'heap-p1' || sheet === 'heap-p2') && (() => {
        const p: PlayerId = sheet === 'heap-p1' ? 'p1' : 'p2';
        const heap = (view.players[p].scrapHeap ?? []).slice().reverse();
        return (
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="hp-title" onClick={() => setSheet(null)}>
            <div className="sheet wide scrolly heapsheet" onClick={(e) => e.stopPropagation()}>
              <h2 id="hp-title">{p === 'p1' ? 'Your' : "Rival's"} Scrap Heap <span className="dim">{heap.length}</span></h2>
              <p className="dim small">Every FLUSHed and UNINSTALLed card, newest first. Open to both players. Scrap-Siphon copies the newest one with an On-Reveal.</p>
              {heap.length ? (
                <ol className="heaplist">
                  {heap.map((c, i) => (
                    <li key={`${c.uid}${i}`}>
                      <span className="card mini"><CardFace defId={c.defId} /></span>
                      <span><b>{moduleDef(c.defId).name}</b><small>{c.via === 'flush' ? 'FLUSHed' : 'UNINSTALLed'}{c.turn ? ` · turn ${c.turn}` : ''}{i === 0 ? ' · newest' : ''}</small></span>
                    </li>
                  ))}
                </ol>
              ) : <p className="dim">Empty so far.</p>}
              <div className="row stick"><button className="primary" onClick={() => setSheet(null)} autoFocus>Back to the match</button></div>
            </div>
          </div>
        );
      })()}

      {sheet === 'feed' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fd-title" onClick={() => setSheet(null)}>
          <div className="sheet wide scrolly" onClick={(e) => e.stopPropagation()}>
            <h2 id="fd-title">Live feed</h2>
            <Feed turns={liveFeed} live={!!playback} />
            <div className="row stick"><button className="primary" onClick={() => setSheet(null)} autoFocus>Back to the match</button></div>
          </div>
        </div>
      )}
      {sheet === 'help' && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="How to play" onClick={() => setSheet(null)}>
          <div className="sheet wide scrolly" onClick={(e) => e.stopPropagation()}>
            <div className="row"><span className="dim">Sound</span><SoundToggles /></div>
            <Guide />
            <div className="row stick"><button className="primary" onClick={() => setSheet(null)} autoFocus>Back to the match</button></div>
          </div>
        </div>
      )}

      {pvp && match.phase !== 'ended' && (pvpWaiting || netNote || !pvpReady || (match.phase === 'overclock-response' && match.pendingRaiseBy === 'p1')) && (
        <div className="pvpbar" role="status" id="pvp-bar">
          <span className="pv-dot" aria-hidden="true" />
          <span>{netNote ?? (!pvpReady ? `Connecting to ${pvp.rivalName}…` : pvpWaiting ? `Locked in. Waiting for ${pvp.rivalName} to lock in…` : `Waiting for ${pvp.rivalName}…`)}</span>
          {rivalIdle >= 90 && <button className="primary sm" id="pvp-claim" onClick={pvpClaim}>{pvp.rivalName} left · claim the win</button>}
          {rivalIdle >= 30 && rivalIdle < 90 && <small className="dim">{pvp.rivalName} has been quiet for {rivalIdle}s</small>}
        </div>
      )}
      {match.phase === 'overclock-response' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="oc-title">
          <div className="sheet">
            {match.pendingRaiseBy === 'p2' ? (
              <>
                <h2 id="oc-title">Rival Overclocked</h2>
                <p>Stakes jump from <b>{match.stakes}x</b> to <b>{match.stakes * 2}x</b>{match.finalDoubled ? '' : ' (the final turn doubles them again)'}.{' '}
                  {ranked ? <>Win and you gain more Clock-Shards, lose and you drop more. Or Abort now and lose only <b>{abortStakes(match)} Clock-Shard{abortStakes(match) > 1 ? 's' : ''}</b>.</> : <>{props.modeLabel} has no Clock-Shards at stake, so this is for bragging rights. Abort ends the match as a loss.</>}</p>
                <div className="row">
                  <button className="ghostbtn" id="oc-decline" onClick={() => { if (pvp) { void pvpSend('ans', { a: false }).then(() => pvpRefresh()); return; } rec({ t: 'ans', a: false }); setMatch(answerOverclock(match, false)); }}>Abort</button>
                  <button className="primary" id="oc-accept" onClick={() => { if (pvp) { void pvpSend('ans', { a: true }).then(() => pvpRefresh()); return; } rec({ t: 'ans', a: true }); setMatch(answerOverclock(match, true)); }}>Accept {match.stakes * 2}x</button>
                </div>
              </>
            ) : (
              <><h2 id="oc-title">Overclock sent</h2><p>Stakes {match.stakes}x → {match.stakes * 2}x. Waiting for {pvp ? pvp.rivalName : 'the Rival'} to accept or Abort…</p></>
            )}
          </div>
        </div>
      )}

      {sheet === 'quit' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="q-title">
          <div className="sheet">
            <h2 id="q-title">Abort the match?</h2>
            <p>You retreat and the Rival wins.{' '}
              {ranked ? <>Aborting costs <b>{abortStakes(match)} Clock-Shard{abortStakes(match) > 1 ? 's' : ''}</b>, while losing at the final scan costs <b>{match.finalDoubled ? match.stakes : Math.min(8, match.stakes * 2)}</b>{match.finalDoubled ? '' : ' (the final turn doubles the stakes)'}. Cred is never lost, but you skip the completion reward.</>
                : <>Nothing is lost in {props.modeLabel}, but you skip the completion rewards.</>}</p>
            <div className="row">
              <button className="ghostbtn" onClick={() => setSheet(null)}>Stay</button>
              <button className="primary" id="q-yes" onClick={() => {
                setSheet(null);
                if (pvp) { void pvpSend('dc'); if (lsRef.current) lsRef.current = { ...lsRef.current, canon: disconnect(lsRef.current.canon, pvp.seat) }; setMatch(disconnect(match, 'p1')); return; }
                rec({ t: 'dc', p: 'p1' }); setMatch(disconnect(match, 'p1'));
              }}>Abort</button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className={`modal result ${result.winner === 'p1' ? 'w' : result.winner === 'p2' ? 'l' : 'd'}`} role="dialog" aria-modal="true" aria-labelledby="r-title">
          <div className="rays" aria-hidden="true" />
          {finisher && <div className="finisher" aria-hidden="true"><i className="fs-slash" /><i className="fs-slash s2" /><b>SOLAR-PRIME FINISH</b></div>}
          <div className={`sheet ${result.winner === 'p1' ? 'win' : result.winner === 'draw' ? 'draw' : 'lose'}`}>
            <div className="r-bot"><Bot rig={props.bot.rig} skin={props.looks?.skin} palette={props.looks?.palette} visor={props.looks?.visor} aura={props.looks?.aura} mood={myMood} size={130} pose={result.winner === 'p1' ? 'win' : result.winner === 'p2' ? 'lose' : 'battle'} /></div>
            <h2 id="r-title" className="r-title">{(tutorial ? 'Trained!' : result.winner === 'p1' ? 'Victory' : result.winner === 'draw' ? 'Draw' : 'Defeat').split('').map((ch, i) => <span key={i} style={{ ['--i' as string]: i }}>{ch}</span>)}</h2>
            <p className="why">
              {tutorial ? 'You know how to play. Here is everything in six lines:' :
                result.reason === 'disconnect' ? (result.winner === 'p1' ? 'Rival aborted.' : 'You aborted.') :
                result.scores.p1 === result.scores.p2 ? `Power tied ${result.scores.p1}–${result.scores.p2}; tiles ${result.tiles.p1}–${result.tiles.p2}.` : `Final Grid Power after Turn ${lastTurn(match)}.`}
            </p>
            <div className="final">
              <span className="p1"><b>{result.scores.p1}</b>You</span>
              <span className="vs">vs</span>
              <span className="p2"><b>{result.scores.p2}</b>{pvp?.rivalName ?? 'Rival'}</span>
            </div>
            {tutorial && (
              <ol className="tut-recap">
                <li><b>Score</b> = the Power of all your cards on the grid. Highest after the last turn wins.</li>
                <li><b>Bandwidth</b> pays for cards. You get 1 more each turn.</li>
                <li>Both players play <b>at the same time</b>, then everything flips at once.</li>
                <li>Cards change their <b>neighbours</b>. A card at 0 Power is destroyed.</li>
                <li>Three matching pieces in a line or L-shape make a <b>Chain-Fuse</b>. <b>Overclock</b> doubles the stakes.</li>
                <li><b>FLUSH</b> swaps a card in your hand for a new one. <b>UNINSTALL</b> clears your own card off a tile so you can play a better one there.</li>
              </ol>
            )}
            {tutorial && props.tutorialReward && (
              <div className="tut-reward" id="tut-reward">
                <span className="tr-badge" aria-hidden="true">{itemById(TUTORIAL_REWARD.item)?.look}</span>
                <div>
                  <b>Training reward</b>
                  <span>+{TUTORIAL_REWARD.cred} Cred · {itemById(TUTORIAL_REWARD.item)?.name} (equip it in Profile)</span>
                </div>
              </div>
            )}
            {result.rewound && <p className="rewound">{result.rewound === 'p1' ? 'Temporal Buffer rewound your close loss on Power to a tie: decided on tiles.' : 'The Rival\'s Temporal Buffer rewound their close loss to a tie: decided on tiles.'}</p>}
            {pvp && (
              <div className={`pvprate ${pvpResult?.status ?? 'pending'}`} id="pvp-rate">
                {!pvpResult || pvpResult.status === 'active' ? <span>Confirming the result with {pvp.rivalName}…</span>
                  : pvpResult.status === 'disputed' ? <span>Your screens disagreed on the result, so no rating changed.</span>
                  : !pvp.ranked ? <span>Friend match: no PvP Rating at stake.</span>
                  : pvpResult.delta ? (
                    <>
                      <small>PvP Rating</small>
                      <b>{pvpResult.delta[`${pvp.seat}_rating`]}</b>
                      <em className={pvpResult.delta[pvp.seat] >= 0 ? 'up' : 'down'}>{pvpResult.delta[pvp.seat] >= 0 ? '▲ +' : '▼ '}{pvpResult.delta[pvp.seat]}</em>
                    </>
                  ) : <span>Result confirmed.</span>}
              </div>
            )}
            {!tutorial && report && <RewardReport report={report} stakes={result.stakes} fuses={fuseCount.current} />}
            <div className="row">
              {report?.shards && report.shards.after.rank > report.shards.before.rank
                ? <button className="primary climb" id="to-ladder" onClick={props.onExit}>Climb to rank {report.shards.after.rank} ›</button>
                : <button className="ghostbtn" id="to-hub" onClick={props.onExit}>Battle Hub</button>}
              {props.replay && <button className="ghostbtn" id="review" onClick={() => setReview(true)}>Review grid</button>}
              <button className="primary" id="rematch" onClick={props.onRematch} autoFocus>{tutorial ? 'Play a real match' : props.rematchLabel ?? 'Rematch'}</button>
            </div>
          </div>
        </div>
      )}
      {review && result && props.replay && (
        <ReplayViewer log={{ ...props.replay, actions: [...moves.current] }} myName={props.bot.name} myRig={props.bot.rig}
          startAtEnd onClose={() => setReview(false)} />
      )}
    </main>
    </TickCtx.Provider>
  );
}

