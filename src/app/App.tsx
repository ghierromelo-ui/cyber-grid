import { useEffect, useRef, useState } from 'react';
import { createMatch, createTutorialMatch, newReplayLog, PRESETS, RIGS, replayFinal, type MatchResult, type MatchState, type ReplayLog, type RigId, type Telemetry } from '../engine';
import { Bot } from './Bot';
import { Hub, Onboard, type Tab } from './Hub';
import { MatchScreen } from './Match';
import { audio } from './audio';
import { credFor, summarise } from './economy';
import { isOffMeta } from './missions';
import { recordMatch, useProfile, walletOf, type SavedLoadout } from './profile';
import { looksOf } from './shop';

export interface Saved { screen: 'hub' | 'match'; tab: Tab; match: MatchState | null; matchId: number; tutorial: boolean; loadoutId: string | null; replay?: ReplayLog | null }

type Hot = { snapshot: (fn: () => unknown) => void };
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;

/** The Rival is one of the other Rigs (every Rig can appear as a Rival, unlocked or not). */
const rivalFor = (r: RigId, seed: number): RigId => { const others = (Object.keys(RIGS) as RigId[]).filter((x) => x !== r); return others[seed % others.length]; };
function newMatch(l: SavedLoadout) {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  const rr = rivalFor(l.rig, seed);
  const rival = { rig: rr, neutrals: PRESETS[rr] };
  return { state: createMatch(seed, l, rival), log: newReplayLog(seed, l, rival) };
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
  const [tab, setTab] = useState<Tab>(saved.tab ?? 'home');
  const [match, setMatch] = useState<MatchState | null>(saved.match ?? null);
  const [matchId, setMatchId] = useState(saved.matchId ?? 0);
  const [tutorial, setTutorial] = useState(saved.tutorial ?? false);
  const [loadoutId, setLoadoutId] = useState<string | null>(saved.loadoutId ?? null);
  const [replay, setReplay] = useState<ReplayLog | null>(saved.replay ?? null);
  const latest = useRef<Saved>({ screen, tab, match, matchId, tutorial, loadoutId, replay });
  latest.current = { screen, tab, match, matchId, tutorial, loadoutId, replay };
  useEffect(() => { hot?.snapshot(() => latest.current); }, []);
  // Global cosmetics: card foil, sound pack, haptics.
  const looks = profile ? looksOf(walletOf(profile), profile.botRig) : {};
  useEffect(() => {
    const b = document.body;
    b.classList.forEach((c) => c.startsWith('foil-') && b.classList.remove(c));
    if (looks.foil) b.classList.add(looks.foil);
    audio.setPack(looks.sfx === 'retro' ? 'retro' : 'core');
    audio.setHaptics(!!looks.haptics);
  }, [looks.foil, looks.sfx, looks.haptics]);

  if (link.status === 'linking') {
    return <main className="boot"><Bot rig="striker" mood="think" size={120} /><p>Linking your Rig-Link…</p></main>;
  }
  if (link.status === 'error' && !profile) {
    return (
      <main className="boot">
        <Bot rig="aegis" mood="worried" size={120} />
        <p>Couldn't reach your cloud save. Nothing was changed.</p>
        <div className="row">
          <button className="primary" onClick={() => location.reload()}>Retry</button>
          <button className="ghostbtn" onClick={link.goGuest}>Play as guest</button>
        </div>
      </main>
    );
  }
  if (!profile) return <Onboard mode={link.mode} onCreate={(p) => { save(p); setTab('home'); }} />;

  const active = profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0];
  const startMatch = () => { const m = newMatch(active); setTutorial(false); setLoadoutId(active.id); setMatch(m.state); setReplay(m.log); setMatchId((n) => n + 1); setScreen('match'); };
  const startTutorial = () => { setTutorial(true); setReplay(null); setMatch(createTutorialMatch()); setMatchId((n) => n + 1); setScreen('match'); };

  const onFinish = (r: MatchResult, fuses: number, log?: ReplayLog, tel?: Telemetry, rival?: RigId) => {
    if (tutorial) { if (!profile.tutorialDone) save({ ...profile, tutorialDone: true }); return; }
    const l = profile.loadouts.find((x) => x.id === loadoutId) ?? active;
    const outcome = r.winner === 'p1' ? 'win' : r.winner === 'p2' ? 'loss' : 'draw';
    const c = credFor(r, 'p1', profile.stats.streak);
    const sum = summarise(r, l.rig, tel, isOffMeta(l.neutrals));
    save(recordMatch(profile, {
      at: Date.now(), rig: l.rig, rival: rival ?? log?.p2.rig ?? 'striker', outcome, reason: r.reason, you: r.scores.p1, them: r.scores.p2,
      stakes: r.stakes, cred: c.total, credLines: c.lines, fuses, rewound: r.rewound === 'p1', replay: verified(log, r),
    }, sum));
  };

  if (screen === 'match' && match) {
    return (
      <MatchScreen key={matchId} match={match} setMatch={setMatch} cred={profile.cred} streak={profile.stats.streak} tutorial={tutorial} replay={tutorial ? null : replay}
        bot={{ name: profile.botName, rig: match.players.p1.rig, tagline: profile.tagline }} looks={looksOf(walletOf(profile), match.players.p1.rig)}
        onFinish={onFinish} onRematch={startMatch} onExit={() => { setScreen('hub'); setMatch(null); }} />
    );
  }
  return (
    <Hub profile={profile} save={save} mode={link.mode} saving={link.saving} status={link.status}
      tab={tab} setTab={setTab} onPlay={startMatch} onTutorial={startTutorial} />
  );
}
