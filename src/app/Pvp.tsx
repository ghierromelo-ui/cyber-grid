// ─── Live PvP: hub panel, matchmaking overlay and the PvP leaderboard ───────
import { useEffect, useRef, useState } from 'react';
import { RIGS, type Loadout, type PlayerId, type RigId } from '../engine';
import { SITE_SIGNIN } from '../net/backend';
import {
  cancelSearch, createChallenge, currentMatch, findMatch, joinChallenge, myPvp, pvpEnabled, pvpUser, seatOf, topPvp,
  type PvpMatch, type PvpRow,
} from '../net/pvp';
import { audio } from './audio';
import { Bot } from './Bot';
import { RIVAL_COLOR } from './rigInfo';

export interface PvpStart { match: PvpMatch; seat: PlayerId }

/** Signed in with an account? (PvP needs one: ratings and matches belong to accounts.) */
export function usePvpAccount() {
  const [uid, setUid] = useState<string | null | undefined>(pvpEnabled ? undefined : null);
  useEffect(() => { if (pvpEnabled) void pvpUser().then(setUid).catch(() => setUid(null)); }, []);
  return uid;
}

export function PvpBoard({ rows, me, compact }: { rows: PvpRow[] | null; me?: string; compact?: boolean }) {
  if (!rows) return <p className="dim small">Loading the PvP leaderboard…</p>;
  if (!rows.length) return <p className="dim small">No rated PvP matches yet. Be the first on the board.</p>;
  return (
    <ol className={`pvpboard ${compact ? 'compact' : ''}`} id="pvp-board">
      {rows.map((r, i) => (
        <li key={`${r.handle}-${i}`} className={`${i < 3 ? `top${i + 1}` : ''} ${me && r.handle === me ? 'me' : ''}`}>
          <span className="pb-pos">{i + 1}</span>
          <span className="pb-name"><b>{r.handle}</b><small>{RIGS[r.rig as RigId]?.name ?? r.rig}</small></span>
          <span className="pb-rec">{r.wins}-{r.losses}{r.draws ? `-${r.draws}` : ''}</span>
          <span className="pb-rating">{r.rating}</span>
        </li>
      ))}
    </ol>
  );
}

/** The PvP panel in the Battle Hub: your rating, friend challenges, and the top of the PvP leaderboard. */
export function PvpPanel({ handle, onChallenge, onJoin, uid }: { handle: string; uid: string | null | undefined; onChallenge: () => void; onJoin: (code: string) => void }) {
  const [rows, setRows] = useState<PvpRow[] | null>(null);
  const [mine, setMine] = useState<PvpRow | null>(null);
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!uid) return;
    void topPvp(10).then(setRows).catch(() => setRows([]));
    void myPvp().then(setMine).catch(() => {});
  }, [uid]);
  if (!pvpEnabled) return <p className="dim">Live PvP needs online accounts, which this build of the game does not have. Play it at the website version of Cyber-Grid.</p>;
  if (uid === undefined) return <p className="dim">Checking your account…</p>;
  if (!uid) {
    return (
      <div className="bh-pvp">
        <p className="dim">Live PvP pits you against real players, and your PvP Rating goes on a public leaderboard. It needs a free account so your rating and matches are yours.</p>
        <a className="primary sm" id="pvp-signin" href={SITE_SIGNIN}>Sign in or create an account</a>
      </div>
    );
  }
  return (
    <div className="bh-pvp">
      <div className="pv-me">
        <span className="p-kicker">Your PvP Rating</span>
        <b id="pvp-my-rating">{mine?.rating ?? 1000}</b>
        <span className="dim small">{mine ? `${mine.wins}-${mine.losses}${mine.draws ? `-${mine.draws}` : ''} · best ${mine.best}` : 'Unrated: play a Quick Match to get on the board'}</span>
      </div>
      <p className="dim small">Quick Match finds a real Rival with your deck ({handle}). Both of you plan at the same time; the board flips when you both lock in. Friend matches use a code and don't change your rating.</p>
      <div className="pv-friend">
        <button className="ghostbtn" id="pvp-challenge" onClick={onChallenge}>Challenge a friend</button>
        <form className="pv-join" onSubmit={(e) => { e.preventDefault(); if (code.trim()) onJoin(code.trim()); }}>
          <input id="pvp-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))} placeholder="Friend's code" aria-label="Friend's match code" autoCapitalize="characters" />
          <button className="primary sm" id="pvp-join" disabled={code.trim().length < 6}>Join</button>
        </form>
      </div>
      <span className="p-kicker">PvP leaderboard</span>
      <PvpBoard rows={rows} me={handle} compact />
    </div>
  );
}

type LobbyKind = { kind: 'quick' } | { kind: 'challenge' } | { kind: 'join'; code: string };
/** Full-screen while we look for (or wait for) a Rival. Polls the server; hands the match over when it starts. */
export function PvpLobby({ how, handle, loadout, onStart, onClose }: { how: LobbyKind; handle: string; loadout: Loadout; onStart: (s: PvpStart) => void; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    let alive = true;
    const t0 = Date.now();
    const tick = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000);
    const start = async (m: PvpMatch | null) => {
      if (!m || m.status !== 'active' || done.current || !alive) return false;
      const uid = await pvpUser();
      if (!uid) return false;
      done.current = true;
      audio.sfx('reveal');
      onStart({ match: m, seat: seatOf(m, uid) });
      return true;
    };
    let poll: ReturnType<typeof setInterval> | undefined;
    (async () => {
      try {
        if (how.kind === 'join') { await start(await joinChallenge(how.code, handle, loadout)); return; }
        if (how.kind === 'challenge') {
          const m = await createChallenge(handle, loadout);
          if (alive) setCode(m?.code ?? null);
          poll = setInterval(() => { void currentMatch().then(start).catch(() => {}); }, 2000);
          return;
        }
        const look = async () => { if (!done.current) await start(await findMatch(handle, loadout)); };
        await look();
        poll = setInterval(() => { void look().catch((e) => setErr((e as Error).message)); }, 2500);
      } catch (e) { if (alive) setErr((e as Error).message); }
    })();
    return () => { alive = false; clearInterval(tick); if (poll) clearInterval(poll); if (!done.current) void cancelSearch().catch(() => {}); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rigs = Object.keys(RIGS) as RigId[];
  return (
    <div className="modal pvplobby" role="dialog" aria-modal="true" aria-labelledby="pl-title">
      <div className="sheet">
        <span className="p-kicker">Live PvP</span>
        <h2 id="pl-title">{how.kind === 'quick' ? 'Finding a Rival' : how.kind === 'challenge' ? 'Challenge a friend' : 'Joining your friend'}</h2>
        <div className="pl-radar" aria-hidden="true">
          <i /><i /><i />
          <span className="pl-bot"><Bot rig={rigs[Math.floor(secs / 2) % rigs.length]} color={RIVAL_COLOR} mood="idle" size={64} pose="stand" flip /></span>
        </div>
        {err ? <p className="err" id="pl-err">{err}</p>
          : how.kind === 'challenge' ? (
            code ? (
              <>
                <p>Send this code to a friend. The match starts as soon as they join.</p>
                <button className="pl-code" id="pl-code" onClick={() => { void navigator.clipboard?.writeText(code); audio.sfx('tap'); }} aria-label={`Match code ${code}. Tap to copy`}>{code}<small>tap to copy</small></button>
              </>
            ) : <p className="dim">Opening a lobby…</p>
          ) : <p>{how.kind === 'quick' ? `Searching for a real player… ${secs}s` : 'Connecting…'}</p>}
        {how.kind === 'quick' && secs >= 45 && !err && <p className="dim small">Few players are online right now. Keep waiting, or challenge a friend with a code.</p>}
        <div className="row"><button className="ghostbtn" id="pl-cancel" onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  );
}
