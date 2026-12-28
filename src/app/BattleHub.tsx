// ─── JACK-IN Battle Hub: mode picker, ladder card, Breach map, Port lobby ────
import { useEffect, useState, type ReactNode } from 'react';
import { RIGS, type MatchRules, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { kernelLevel } from './kernel';
import { MAX_RANK, STRENGTHS, TIERS, botFor, daysLeft, klBracket, matchRating, newLadder, rankLabel, rootPosition, seasonAt, tierOf, type LadderState } from './ladder';
import { MODES, breachNodes, freshBreach, nodeOpen, parsePort, portCode, type ModeId, type PortSetup } from './modes';
import type { Profile } from './profile';
import { RankBadge, ShardBar } from './Rewards';
import { RIVAL_COLOR } from './rigInfo';
import type { PlayRequest } from './App';
import { PvpLobby, PvpPanel, usePvpAccount } from './Pvp';
import { MODE_ART } from './scenes';

/** Wide layouts show the mode list inline; phones open it as a sheet. */
function useWide(q = '(min-width: 900px)') {
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return wide;
}
const rigs = () => Object.keys(RIGS) as RigId[];
const ICON: Record<ModeId, ReactNode> = {
  ladder: <path d="M6 26 L12 18 L17 22 L26 8 M20 8 H26 V14" />,
  sandbox: <><rect x="6" y="6" width="20" height="20" rx="3" /><path d="M6 16 H26 M16 6 V26" /></>,
  breach: <><path d="M16 4 L27 9 V17 C27 23 22 27 16 29 C10 27 5 23 5 17 V9 Z" /><path d="M12 16 L15 19 L21 12" /></>,
  port: <><circle cx="9" cy="16" r="4" /><circle cx="23" cy="9" r="4" /><circle cx="23" cy="23" r="4" /><path d="M13 14 L19 11 M13 18 L19 21" /></>,
  pvp: <><path d="M6 6 L20 20 M20 20 L18 25 M20 20 L25 18" /><path d="M26 6 L12 20 M12 20 L14 25 M12 20 L7 18" /></>,
};

export function BattleHub({ profile, save, onPlay, deckChip }: { profile: Profile; save: (p: Profile) => void; onPlay: (r: PlayRequest) => void; deckChip: ReactNode }) {
  const now = new Date();
  const mode: ModeId = profile.mode ?? 'ladder';
  const setMode = (m: ModeId) => { audio.sfx('tap'); save({ ...profile, mode: m }); };
  const ladder = profile.ladder ?? newLadder(seasonAt(now).id);
  const season = seasonAt(now);
  const kl = kernelLevel(profile.collection);
  const nodes = breachNodes(now);
  const breach = freshBreach(profile.breach, now);
  const [sandRival, setSandRival] = useState<RigId | 'any'>('any');
  const [node, setNode] = useState<string | null>(null);
  const firstOpen = nodes.find((n, i) => nodeOpen(nodes, breach, i) && !breach.cleared.includes(n.id)) ?? nodes[nodes.length - 1];
  const pickedNode = nodes.find((n) => n.id === node) ?? firstOpen;
  const [port, setPort] = useState<PortSetup>(profile.port ?? { rules: {}, rival: 'aegis', strength: 1, seed: 1 + Math.floor(Math.random() * 2 ** 31) });
  const [ladderInfo, setLadderInfo] = useState(false);
  const pvpUid = usePvpAccount();
  const [lobby, setLobby] = useState<null | { kind: 'quick' } | { kind: 'challenge' } | { kind: 'join'; code: string }>(null);
  const loadout = profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0];

  const status: Record<ModeId, string> = {
    ladder: rankLabel(ladder),
    sandbox: 'No Shards at stake',
    breach: `${breach.cleared.length}/${nodes.length} nodes`,
    port: 'Custom rules',
    pvp: pvpUid ? 'Real players · rated' : 'Needs an account',
  };
  const go = () => {
    audio.sfx('tap');
    if (mode === 'ladder') onPlay({ mode });
    else if (mode === 'sandbox') onPlay({ mode, rival: sandRival === 'any' ? undefined : sandRival });
    else if (mode === 'breach') onPlay({ mode, node: pickedNode.id });
    else if (mode === 'pvp') setLobby({ kind: 'quick' });
    else { save({ ...profile, mode, port }); onPlay({ mode, port }); }
  };
  const playSub = mode === 'ladder' ? `Ranked · stakes 1 Clock-Shard, final turn 2x`
    : mode === 'sandbox' ? `Unranked · vs ${sandRival === 'any' ? 'any frame' : RIGS[sandRival].name}`
    : mode === 'breach' ? `${pickedNode.name} · ${breach.cleared.includes(pickedNode.id) ? 'cleared' : `bounty ${pickedNode.bounty.cred} Cred`}`
    : mode === 'pvp' ? (pvpUid ? 'Quick Match · real Rival · PvP Rating' : 'Sign in to play real Rivals')
    : `Port Direct · ${STRENGTHS[port.strength].label} ${RIGS[port.rival].name}`;
  const breachLocked = mode === 'breach' && !nodeOpen(nodes, breach, nodes.indexOf(pickedNode));

  const [sheet, setSheet] = useState(false);
  const cur = MODES.find((m) => m.id === mode)!;
  const wide = useWide();
  const picker = (
    <>
            <div className="bh-modes" role="radiogroup" aria-label="Mode">
              {MODES.map((m) => (
                <button key={m.id} id={`mode-${m.id}`} role="radio" aria-checked={mode === m.id} className={`bh-mode m-${m.id} ${mode === m.id ? 'on' : ''}`} onClick={() => { audio.sfx('tap'); setMode(m.id); }}>
                  <img className="bh-art" src={MODE_ART[m.id]} alt="" aria-hidden="true" loading="lazy" />
                  <svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[m.id]}</svg>
                  <span><small>{m.kicker}</small><b>{m.name}</b><em>{status[m.id]}</em></span>
                </button>
              ))}
            </div>
            <div className={`bh-panel p-${mode}`} key={mode}>
              {mode === 'ladder' && (
                <div className="bh-ladder">
                  <RankBadge l={ladder} size={58} />
                  <div className="bh-l-main">
                    <span className="p-kicker">Season {season.id} · {season.name} · {daysLeft(season, now)} days left</span>
                    <b>{rankLabel(ladder)}</b>
                    <ShardBar l={ladder} />
                    <span className="dim small">{ladder.rank >= MAX_RANK ? `${ladder.root} Root points: projected position #${rootPosition(ladder.root)}` : `${10 - ladder.shards} Clock-Shards to rank ${ladder.rank + 1}`}</span>
                  </div>
                  <button className="linkbtn" id="ladder-info" onClick={() => setLadderInfo(true)}>Tiers &amp; season</button>
                </div>
              )}
              {mode === 'sandbox' && (
                <div className="bh-sandbox">
                  <p className="dim">Test any deck. Results never touch your rank; you still earn Cred, Sync-Bits and Flux-Dust.</p>
                  <span className="p-kicker">Rival frame</span>
                  <div className="filters scroller" role="radiogroup">
                    {(['any', ...rigs()] as const).map((r) => (
                      <button key={r} id={`sb-${r}`} role="radio" aria-checked={sandRival === r} className={`chip ${sandRival === r ? 'on' : ''}`} onClick={() => setSandRival(r)}>{r === 'any' ? 'Any' : RIGS[r].name}</button>
                    ))}
                  </div>
                </div>
              )}
              {mode === 'breach' && (
                <div className="bh-breach">
                  <p className="dim">This week's firewall. Clear nodes in order; each pays its bounty once a week. Resets Monday.</p>
                  <ol className="nodes">
                    {nodes.map((n, i) => {
                      const done = breach.cleared.includes(n.id), open = nodeOpen(nodes, breach, i);
                      return (
                        <li key={n.id}>
                          <button id={`node-${i + 1}`} className={`node ${done ? 'done' : open ? 'open' : 'locked'} ${pickedNode.id === n.id ? 'on' : ''} ${i === 5 ? 'boss' : ''}`}
                            disabled={!open} onClick={() => setNode(n.id)} aria-label={`Node ${i + 1}: ${n.name}${done ? ', cleared' : open ? '' : ', locked'}`}>
                            <span className="n-num">{done ? '✓' : i + 1}</span>
                            <span className="n-bot"><Bot rig={n.rival} color={RIVAL_COLOR} mood="idle" size={34} pose="stand" flip /></span>
                            <span className="n-txt"><b>{n.name}</b><small>{n.twist}</small></span>
                            <span className="n-pay">{done ? 'Cleared' : `${n.bounty.cred} Cred · ${n.bounty.dust} Dust`}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
              {mode === 'port' && <PortLobby port={port} setPort={setPort} />}
              {mode === 'pvp' && <PvpPanel handle={profile.handle} uid={pvpUid} onChallenge={() => setLobby({ kind: 'challenge' })} onJoin={(code) => setLobby({ kind: 'join', code })} />}
            </div>
            {mode !== 'port' && mode !== 'breach' && mode !== 'pvp' && (
              <span className="bh-mm dim small">Matchmaking: rating {matchRating(ladder.mmr, kl)} (MMR {ladder.mmr}, Kernel bracket {klBracket(kl)}) · {botFor(matchRating(ladder.mmr, kl)).label} Rivals</span>
            )}
    </>
  );
  return (
    <section className="battlehub" aria-label="Battle Hub">
      {wide && <div className="bh-inline">{picker}</div>}
      {!wide && <button className={`modebtn m-${mode}`} id="mode-pick" onClick={() => { audio.sfx('tap'); setSheet(true); }} aria-label={`Mode: ${cur.name}. Change mode`}>
        <img className="bh-art" src={MODE_ART[mode]} alt="" aria-hidden="true" />
        <svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[mode]}</svg>
        <span><small>{cur.kicker}</small><b>{cur.name}</b></span>
        <em>{playSub}</em>
        <i aria-hidden="true">▴</i>
      </button>}
      <div className="playbar">
        {deckChip}
        <button className="primary play" id="play" onClick={go} disabled={breachLocked || (mode === 'pvp' && !pvpUid)}><span>{mode === 'pvp' ? 'Find a Rival' : 'Jack in'}</span></button>
      </div>

      {sheet && !wide && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ms-title" onClick={() => setSheet(false)}>
          <div className="sheet wide modesheet" onClick={(e) => e.stopPropagation()}>
            <div className="gs-head"><h2 id="ms-title">Choose a mode</h2><button className="iconbtn" id="mode-close" aria-label="Close" onClick={() => setSheet(false)}>✕</button></div>
            {picker}
            <div className="row"><button className="primary" id="mode-done" onClick={() => { if (mode === 'port') save({ ...profile, mode, port }); setSheet(false); }}>Done</button></div>
          </div>
        </div>
      )}
      {ladderInfo && <LadderInfo ladder={ladder} onClose={() => setLadderInfo(false)} />}
      {lobby && <PvpLobby how={lobby} handle={profile.handle} loadout={{ rig: loadout.rig, neutrals: loadout.neutrals }} onClose={() => setLobby(null)}
        onStart={(st) => { setLobby(null); onPlay({ mode: 'pvp', pvp: st }); }} />}
    </section>
  );
}

/** Pulse Ladder rules, tiers and past seasons. */
export function LadderInfo({ ladder, onClose }: { ladder: LadderState; onClose: () => void }) {
  const season = seasonAt(new Date());
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="li-title" onClick={onClose}>
      <div className="sheet wide scrolly" onClick={(e) => e.stopPropagation()}>
        <div className="gs-head"><h2 id="li-title">Pulse Ladder</h2><button className="iconbtn" id="li-close" aria-label="Close" onClick={onClose}>✕</button></div>
        <div className="bh-ladder">
          <RankBadge l={ladder} size={58} />
          <div className="bh-l-main">
            <span className="p-kicker">Season {season.id} · {season.name} · {daysLeft(season, new Date())} days left</span>
            <b>{rankLabel(ladder)}</b>
            <ShardBar l={ladder} />
            <span className="dim small">{ladder.rank >= MAX_RANK ? `${ladder.root} Root points: projected position #${rootPosition(ladder.root)}` : `${10 - ladder.shards} Clock-Shards to rank ${ladder.rank + 1}`}</span>
          </div>
        </div>
        <p>Every rank takes 10 Clock-Shards. A match stakes 1 Shard; the final turn doubles it, and each accepted Overclock doubles it again, up to 8. Win to gain the stakes, lose to drop them. <b>Abort</b> retreats at the stakes before the final-turn double, so it always costs less than losing. Cred is never lost.</p>
        <p><b>Rank rewards.</b> Every rank you reach for the first time each season has a reward on the ladder road: Cred, Flux-Dust, Sync-Bits or Reroll Coins, and a new title at the start of each tier. Tap a glowing rank to claim it.</p>
        <p>From Packet (rank 10) up, you cannot fall out of a tier once you reach it this season. At rank 100 you reach Root: further Shards become Root points, and a lower position number is better.</p>
        <p className="dim">Season {season.id} ({season.name}) runs {season.weeks} weeks and ends {season.end.toLocaleDateString()}. At the end you get Cred for the highest tier you reached and start the next season 8 ranks lower.</p>
        <table className="tiers-t">
          <thead><tr><th>Tier</th><th>Ranks</th><th>Season Cred</th></tr></thead>
          <tbody>{TIERS.map((t) => (
            <tr key={t.id} className={tierOf(ladder.peak).id === t.id ? 'on' : ''}>
              <td><i style={{ background: t.color }} />{t.name}</td><td>{t.from === t.to ? `${t.from}+` : `${t.from}–${t.to}`}</td><td>{t.payout}</td>
            </tr>
          ))}</tbody>
        </table>
        {(ladder.history?.length ?? 0) > 0 && (
          <><h3>Past seasons</h3><ul className="seasons">{ladder.history!.map((h) => <li key={h.season}>Season {h.season}: {h.tier} (peak rank {h.peak}) · +{h.cred} Cred</li>)}</ul></>
        )}
      </div>
    </div>
  );
}

function PortLobby({ port, setPort }: { port: PortSetup; setPort: (p: PortSetup) => void }) {
  const [join, setJoin] = useState('');
  const [err, setErr] = useState('');
  const r = port.rules;
  const rule = (patch: Partial<MatchRules>) => {
    const rules: MatchRules = { ...r, ...patch };
    (Object.keys(rules) as (keyof MatchRules)[]).forEach((k) => {
      const v = rules[k];
      if (v === undefined || v === 0 || ((k === 'overclock' || k === 'finalDouble') && v === true)) delete rules[k];
    });
    setPort({ ...port, rules });
  };
  const code = portCode(port);
  const Toggle = ({ id, on, set, label }: { id: string; on: boolean; set: (v: boolean) => void; label: string }) => (
    <label className="toggle" htmlFor={id}><input id={id} type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span aria-hidden="true" /> {label}</label>
  );
  const Step = ({ id, v, set, label }: { id: string; v: number; set: (n: number) => void; label: string }) => (
    <div className="stepper"><span>{label}</span>
      <button className="iconbtn" aria-label={`Less ${label}`} disabled={v <= 0} onClick={() => set(v - 1)}>−</button>
      <b id={id}>+{v}</b>
      <button className="iconbtn" aria-label={`More ${label}`} disabled={v >= 2} onClick={() => set(v + 1)}>+</button>
    </div>
  );
  return (
    <div className="bh-port">
      <p className="dim">A custom lobby against a bot. Share the port code: anyone who enters it gets the same rules, Rival and shuffle. Practice only: it earns Sync-Bits, nothing else.</p>
      <div className="port-grid">
        <Toggle id="pr-oc" on={r.overclock !== false} set={(v) => rule({ overclock: v })} label="Overclock" />
        <Toggle id="pr-fd" on={r.finalDouble !== false} set={(v) => rule({ finalDouble: v })} label="Final-turn double" />
        <Step id="pr-hand" v={r.handBonus ?? 0} set={(n) => rule({ handBonus: n })} label="Opening hand" />
        <Step id="pr-bw" v={r.bandwidthBonus ?? 0} set={(n) => rule({ bandwidthBonus: n })} label="Bandwidth" />
      </div>
      <span className="p-kicker">Rival</span>
      <div className="filters scroller">
        {rigs().map((x) => <button key={x} className={`chip ${port.rival === x ? 'on' : ''}`} aria-pressed={port.rival === x} onClick={() => setPort({ ...port, rival: x })}>{RIGS[x].name}</button>)}
      </div>
      <div className="filters scroller">
        {STRENGTHS.map((s, i) => <button key={s.id} id={`pr-str-${s.id}`} className={`chip ${port.strength === i ? 'on' : ''}`} aria-pressed={port.strength === i} onClick={() => setPort({ ...port, strength: i })}>{s.label}</button>)}
      </div>
      <div className="portcode">
        <span><small>Port code</small><b id="port-code">{code}</b></span>
        <button className="ghostbtn" onClick={() => { void navigator.clipboard?.writeText(code).catch(() => {}); audio.sfx('tap'); }}>Copy</button>
        <button className="ghostbtn" onClick={() => setPort({ ...port, seed: 1 + Math.floor(Math.random() * 2 ** 31) })}>New shuffle</button>
      </div>
      <div className="portjoin">
        <input id="port-join" placeholder="Enter a port code" value={join} onChange={(e) => { setJoin(e.target.value); setErr(''); }} aria-label="Port code to join" />
        <button className="ghostbtn" id="port-join-go" onClick={() => { const p = parsePort(join); if (p) { setPort(p); setJoin(''); audio.sfx('buff'); } else setErr('That code is not valid.'); }}>Load</button>
      </div>
      {err && <span className="err small">{err}</span>}
    </div>
  );
}
