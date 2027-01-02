import { featuredEvent, setPvpAvailable } from './missions';
import { emoteById } from './cosmetics';
import { pvpEnabled, pvpUser } from '../net/pvp';
import { useEffect, useRef, useState } from 'react';
import { createMatch, createTutorialMatch, newReplayLog, PRESETS, RIGS, replayFinal, type MatchResult, type MatchRules, type MatchState, type ReplayLog, type RigId, type Telemetry } from '../engine';
import { Hub, Onboard, normTab, type Tab } from './Hub';
import { Start } from './Start';
import { MatchScreen } from './Match';
import { audio } from './audio';
import { kernelLevel } from './kernel';
import { STRENGTHS, botFor, matchRating, newLadder, seasonAt } from './ladder';
import { breachNodes, modeDef, type ModeId, type PortSetup } from './modes';
import { looksFor, useProfile, type Profile, type SavedLoadout } from './profile';
import { finishTutorial } from './tutorialReward';
import { playedModules, settleMatch, withSeason } from './settle';
import { toView } from './pvpSync';
import type { PvpSeat } from './Match';
import type { PvpStart } from './Pvp';
import type { LadderJump } from './LadderRoad';

/** What the Battle Hub asks for. */
export type PlayRequest =
  | { mode: 'ladder' } | { mode: 'sandbox'; rival?: RigId } | { mode: 'breach'; node: string } | { mode: 'port'; port: PortSetup }
  | { mode: 'pvp'; pvp: PvpStart };
/** A resolved match setup: Rival, bot strength and rules. */
export interface MatchSetup { mode: ModeId; rival: RigId; rating: number; rules?: MatchRules; node?: string; seed?: number; request: PlayRequest; pvp?: PvpSeat }

export interface Saved { started?: boolean; screen: 'hub' | 'match'; tab: Tab; match: MatchState | null; matchId: number; tutorial: boolean; loadoutId: string | null; replay?: ReplayLog | null; setup?: MatchSetup | null }

type Hot = { snapshot: (fn: () => unknown) => void };
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;

/** The Rival is one of the other Rigs (every Rig can appear as a Rival, unlocked or not). */
/** Matchmade Rival Rig. During a featured Rig event, that Rig shows up 2 times in 5. */
const rivalFor = (r: RigId, seed: number): RigId => {
  const others = (Object.keys(RIGS) as RigId[]).filter((x) => x !== r);
  const spot = featuredEvent(new Date()).rig;
  if (spot && spot !== r && (seed >>> 3) % 5 < 2) return spot;
  return others[seed % others.length];
};
/** Resolve a hub request into a concrete setup (matchmaking for Ladder and Sandbox). */
function resolveSetup(p: Profile, l: SavedLoadout, req: PlayRequest): MatchSetup {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  const mm = matchRating((p.ladder ?? newLadder(seasonAt(new Date()).id)).mmr, kernelLevel(p.collection));
  switch (req.mode) {
    case 'ladder': return { mode: 'ladder', rival: rivalFor(l.rig, seed), rating: mm, seed, request: req };
    case 'sandbox': return { mode: 'sandbox', rival: req.rival ?? rivalFor(l.rig, seed), rating: mm, seed, request: req };
    case 'breach': {
      const n = breachNodes(new Date()).find((x) => x.id === req.node) ?? breachNodes(new Date())[0];
      return { mode: 'breach', rival: n.rival, rating: n.rating, rules: n.rules, node: n.id, seed, request: req };
    }
    case 'port': return { mode: 'port', rival: req.port.rival, rating: STRENGTHS[req.port.strength]?.rating ?? 1000, rules: req.port.rules, seed: req.port.seed, request: req };
    case 'pvp': {
      const m = req.pvp.match, seat = req.pvp.seat, them = seat === 'p1' ? 'p2' : 'p1';
      const p1 = { rig: m.p1_loadout.rig, neutrals: [...m.p1_loadout.neutrals] }, p2 = { rig: m.p2_loadout!.rig, neutrals: [...m.p2_loadout!.neutrals] };
      return {
        mode: 'pvp', rival: (them === 'p1' ? p1 : p2).rig, rating: (them === 'p1' ? m.p1_rating : m.p2_rating) ?? 1000, seed: m.seed, request: req,
        pvp: { id: m.id, seat, rivalName: (them === 'p1' ? m.p1_name : m.p2_name) ?? 'Rival', ranked: m.ranked, seed: m.seed, p1, p2 },
      };
    }
  }
}
function newMatch(l: SavedLoadout, st: MatchSetup) {
  if (st.pvp) {
    // PvP: the canonical match (host = p1); this screen shows it from its own seat. The log stays canonical.
    const canon = createMatch(st.pvp.seed, st.pvp.p1, st.pvp.p2, undefined, undefined, true);
    return { state: toView(canon, st.pvp.seat), log: newReplayLog(st.pvp.seed, st.pvp.p1, st.pvp.p2) };
  }
  const seed = st.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  const rival = { rig: st.rival, neutrals: PRESETS[st.rival] };
  return { state: createMatch(seed, l, rival, undefined, st.rules, true), log: newReplayLog(seed, l, rival, st.rules) };
}
/** Keep a replay only if re-running it reproduces the real result exactly. */
function verified(log: ReplayLog | undefined, r: MatchResult): ReplayLog | undefined {
  if (!log) return undefined;
  try { return JSON.stringify(replayFinal(log).result) === JSON.stringify(r) ? JSON.parse(JSON.stringify(log)) : undefined; } catch { return undefined; }
}

export function App({ saved }: { saved: Partial<Saved> }) {
  const link = useProfile();
  const { profile, save } = link;
  const [screen, setScreen] = useState<Saved['screen']>(saved.match ? saved.screen ?? 'hub' : 'hub');
  const [tab, setTab] = useState<Tab>(normTab(saved.tab));
  // The start screen shows on every launch (not when returning mid-match).
  const [started, setStarted] = useState(!!saved.started || !!saved.match);
  const [match, setMatch] = useState<MatchState | null>(saved.match ?? null);
  const [matchId, setMatchId] = useState(saved.matchId ?? 0);
  const [tutorial, setTutorial] = useState(saved.tutorial ?? false);
  /** Whether this tutorial run pays the one-time reward (fixed at the start, since finishing pays it). */
  const [tutReward, setTutReward] = useState(false);
  const [loadoutId, setLoadoutId] = useState<string | null>(saved.loadoutId ?? null);
  const [replay, setReplay] = useState<ReplayLog | null>(saved.replay ?? null);
  const [setup, setSetup] = useState<MatchSetup | null>(saved.setup ?? null);
  const latest = useRef<Saved>({ started, screen, tab, match, matchId, tutorial, loadoutId, replay, setup });
  latest.current = { started, screen, tab, match, matchId, tutorial, loadoutId, replay, setup };
  // Season rollover: pay the finished season when the hub opens.
  const [seasonNote, setSeasonNote] = useState<string | null>(null);
  // A rank-up in the last match(es): the ladder plays the climb when the hub opens.
  const [jump, setJump] = useState<LadderJump | null>(null);
  useEffect(() => {
    if (!profile || screen !== 'hub') return;
    const r = withSeason(profile);
    if (r.profile !== profile) { save(r.profile); if (r.payout) setSeasonNote(`Season over: you finished at ${r.tier}. +${r.payout} Cred.`); }
  }, [profile, screen, save]);
  useEffect(() => { hot?.snapshot(() => latest.current); }, []);
  // PvP missions show only for players who can play PvP (signed in to an account).
  const [, setPvpOk] = useState(false);
  useEffect(() => { if (pvpEnabled) void pvpUser().then((u) => { setPvpAvailable(!!u); setPvpOk(!!u); }).catch(() => {}); }, [profile?.handle]);
  // Global cosmetics: card foil, sound pack, haptics.
  const looks = profile ? looksFor(profile, profile.botRig) : {};
  useEffect(() => {
    const b = document.body;
    b.classList.forEach((c) => c.startsWith('foil-') && b.classList.remove(c));
    if (looks.foil) b.classList.add(looks.foil);
    audio.setPack(looks.sfx === 'retro' ? 'retro' : 'core');
    audio.setHaptics(!!looks.haptics);
  }, [looks.foil, looks.sfx, looks.haptics]);

  if (!started || (!profile && link.status !== 'new')) return <Start link={link} onEnter={() => setStarted(true)} />;
  if (!profile) return <Onboard mode={link.mode} onBack={() => setStarted(false)} onCreate={(p) => { save(p); setTab('top'); }} />;

  const active = profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0];
  const play = (req: PlayRequest) => {
    const st = resolveSetup(profile, active, req);
    const m = newMatch(active, st);
    setSetup(st); setTutorial(false); setLoadoutId(active.id); setMatch(m.state); setReplay(m.log); setMatchId((n) => n + 1); setScreen('match');
  };
  // Rematch: same mode; a new Rival and seed (Port Direct replays the same lobby).
  const rematch = () => {
    // PvP: back to the hub's PvP panel to find the next Rival.
    if (setup?.mode === 'pvp') { setTab('pvp'); setScreen('hub'); setMatch(null); return; }
    play(setup?.request ?? { mode: 'ladder' });
  };
  const startTutorial = () => { setTutReward(!profile.tutorialReward); setTutorial(true); setReplay(null); setMatch(createTutorialMatch()); setMatchId((n) => n + 1); setScreen('match'); };

  const onFinish = (r: MatchResult, fuses: number, log?: ReplayLog, tel?: Telemetry, rival?: RigId) => {
    if (tutorial) {
      const next = finishTutorial(profile);
      if (next !== profile) save(next);
      return undefined;
    }
    const l = profile.loadouts.find((x) => x.id === loadoutId) ?? active;
    const st = setup ?? { mode: 'ladder' as const, rival: rival ?? 'striker', rating: 1000, request: { mode: 'ladder' as const } };
    const node = st.node ? breachNodes(new Date()).find((n) => n.id === st.node) : undefined;
    const { profile: next, report } = settleMatch(profile, {
      mode: st.mode, result: r, loadout: l, rival: st.pvp ? st.rival : rival ?? log?.p2.rig ?? st.rival, rivalRating: st.rating, fuses,
      // PvP logs are canonical (host = p1): the host keeps it as a replay; the guest's own plays are read from their seat.
      log: st.pvp ? (st.pvp.seat === 'p1' ? verified(log, r) : undefined) : verified(log, r), tel, node,
      ...(st.pvp && log ? { played: playedModules(log, st.pvp.seat) } : {}),
    });
    save(next);
    const sh = report.shards;
    if (sh && sh.after.rank > sh.before.rank) setJump((j) => ({ from: j ? Math.min(j.from, sh.before.rank) : sh.before.rank, to: sh.after.rank }));
    return report;
  };

  if (screen === 'match' && match) {
    return (
      <MatchScreen key={matchId} match={match} setMatch={setMatch} tutorial={tutorial} tutorialReward={tutorial && tutReward} replay={tutorial ? null : replay}
        mode={setup?.mode ?? 'ladder'} modeLabel={modeDef(setup?.mode ?? 'ladder').name}
        rivalLabel={setup?.pvp ? `Live PvP · ${setup.pvp.rivalName}` : setup ? `${modeDef(setup.mode).name} · ${botFor(setup.rating).label}` : undefined}
        pvp={tutorial ? undefined : setup?.pvp}
        ai={setup ? botFor(setup.rating) : undefined} rematchLabel={setup?.mode === 'breach' ? 'Retry node' : setup?.mode === 'port' ? 'Run lobby again' : setup?.mode === 'pvp' ? 'Find another Rival' : 'Play again'}
        bot={{ name: profile.botName, rig: match.players.p1.rig, tagline: profile.tagline }} looks={looksFor(profile, match.players.p1.rig)} emotes={profile.unlocks?.filter((u) => !!emoteById(u))}
        onFinish={onFinish} onRematch={tutorial ? () => play({ mode: 'ladder' }) : rematch} onExit={() => { if (jump) setTab('home'); setScreen('hub'); setMatch(null); }} />
    );
  }
  return (
    <Hub profile={profile} save={save} mode={link.mode} saving={link.saving} status={link.status}
      tab={tab} setTab={setTab} onPlay={play} onTutorial={startTutorial} onLogout={() => { setStarted(false); setTab('top'); }}
      link={{ provider: link.provider, cloudAvailable: link.cloudAvailable, accountName: link.accountName, goCloud: link.goCloud, account: link.account }}
      note={seasonNote} clearNote={() => setSeasonNote(null)} jump={jump} clearJump={() => setJump(null)} />
  );
}
