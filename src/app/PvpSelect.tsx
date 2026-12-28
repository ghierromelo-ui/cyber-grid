// ─── Live PvP: its own frame-select screen ──────────────────────────────────
// A grid of frames on top, your player panel and the unknown Rival's panel below,
// and a "Ready to fight" banner once you have picked. Picking a frame makes its deck
// your active deck, since that is the deck the match uses.
import { useEffect, useState } from 'react';
import { RIGS, type RigId } from '../engine';
import { SITE_SIGNIN } from '../net/backend';
import { myPvp, pvpEnabled, topPvp, type PvpRow } from '../net/pvp';
import type { PlayRequest } from './App';
import { audio } from './audio';
import { Emblem } from './Emblem';
import { PvpBoard, PvpLobby, usePvpAccount } from './Pvp';
import { looksFor, rigsOf, type Profile } from './profile';
import { RIG_PORTRAIT } from './rigArt';

type How = 'quick' | 'friend';
const ALL = Object.keys(RIGS) as RigId[];

export function PvpSelect({ profile, save, onPlay }: { profile: Profile; save: (p: Profile) => void; onPlay: (r: PlayRequest) => void }) {
  const uid = usePvpAccount();
  const owned = rigsOf(profile);
  const deckOf = (r: RigId) => profile.loadouts.find((l) => l.id === profile.active && l.rig === r) ?? profile.loadouts.find((l) => l.rig === r);
  const active = profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0];
  const [picked, setPicked] = useState<RigId | null>(null);
  const [hover, setHover] = useState<RigId | null>(null);
  const [how, setHow] = useState<How>('quick');
  const [code, setCode] = useState('');
  const [lobby, setLobby] = useState<null | { kind: 'quick' } | { kind: 'challenge' } | { kind: 'join'; code: string }>(null);
  const [board, setBoard] = useState(false);
  const [rows, setRows] = useState<PvpRow[] | null>(null);
  const [mine, setMine] = useState<PvpRow | null>(null);
  useEffect(() => {
    if (!uid) return;
    void myPvp().then(setMine).catch(() => {});
  }, [uid]);
  useEffect(() => { if (board && uid) void topPvp(20).then(setRows).catch(() => setRows([])); }, [board, uid]);

  const show = hover ?? picked ?? active.rig;
  const pick = (r: RigId) => {
    const d = deckOf(r); if (!d) { audio.sfx('blocked'); return; }
    audio.sfx('lock'); setPicked(r);
    if (d.id !== profile.active || profile.botRig !== r) save({ ...profile, active: d.id, botRig: r });
  };
  const random = () => {
    const ok = ALL.filter((r) => deckOf(r));
    pick(ok[Math.floor(Math.random() * ok.length)]);
  };
  const looks = looksFor(profile, show);
  const deck = deckOf(show);
  const canFight = !!picked && !!uid && pvpEnabled;
  const fight = () => {
    if (!canFight) return;
    audio.sfx('fuse');
    if (how === 'quick') setLobby({ kind: 'quick' });
    else if (code.trim().length >= 6) setLobby({ kind: 'join', code: code.trim() });
    else setLobby({ kind: 'challenge' });
  };

  return (
    <div className="pvpsel">
      <div className="ps-top">
        <div className="ps-mode" role="radiogroup" aria-label="Match type">
          <button role="radio" aria-checked={how === 'quick'} id="ps-quick" className={how === 'quick' ? 'on' : ''} onClick={() => { audio.sfx('tap'); setHow('quick'); }}>Quick Match</button>
          <button role="radio" aria-checked={how === 'friend'} id="ps-friend" className={how === 'friend' ? 'on' : ''} onClick={() => { audio.sfx('tap'); setHow('friend'); }}>Friend Match</button>
        </div>
        <button type="button" className="ps-board" id="ps-board" onClick={() => { audio.sfx('tap'); setBoard(true); }}>🏆 Leaderboard</button>
      </div>

      <div className="ps-grid" role="radiogroup" aria-label="Choose your frame">
        {ALL.map((r) => {
          const has = owned.includes(r), d = deckOf(r);
          const state = !has ? 'locked' : !d ? 'nodeck' : '';
          return (
            <button key={r} type="button" role="radio" aria-checked={picked === r} id={`ps-${r}`} className={`ps-tile r-${r} ${state} ${picked === r ? 'on' : ''}`}
              aria-label={`${RIGS[r].name}${!has ? ', locked' : !d ? ', no deck yet' : ''}`}
              onMouseEnter={() => d && setHover(r)} onMouseLeave={() => setHover(null)} onFocus={() => d && setHover(r)} onBlur={() => setHover(null)}
              onClick={() => pick(r)}>
              <img src={RIG_PORTRAIT[r].stand} alt="" aria-hidden="true" />
              <b>{RIGS[r].name}</b>
              {!has && <span className="ps-lock" aria-hidden="true">🔒</span>}
              {has && !d && <small className="ps-note">No deck</small>}
              {picked === r && <span className="ps-token" aria-hidden="true">P1</span>}
            </button>
          );
        })}
        <button type="button" className="ps-tile random" id="ps-random" aria-label="Random frame" onClick={random}><span aria-hidden="true">?</span><b>Random</b></button>
      </div>

      <div className="ps-panels">
        <section className={`ps-p1 r-${show} ${picked ? 'set' : ''}`} aria-label="You">
          <img className="ps-art" src={RIG_PORTRAIT[show].win} alt="" aria-hidden="true" key={show} style={looks.skin ? { filter: looks.skin } : undefined} />
          <div className="ps-id">
            <b className="ps-name">{RIGS[show].name}</b>
            <span className="ps-handle"><Emblem look={looks.emblem} />{profile.handle}</span>
            <span className="ps-tag">P1 · {mine ? `${mine.rating} PvP Rating` : 'Unrated'}{deck ? ` · ${deck.name}` : ''}</span>
          </div>
        </section>
        <section className="ps-p2" aria-label="Rival">
          <span className="ps-q" aria-hidden="true">?</span>
          <div className="ps-id">
            <b className="ps-name">{how === 'quick' ? 'Random Rival' : 'Your friend'}</b>
            {how === 'friend' ? (
              <form className="ps-code" onSubmit={(e) => { e.preventDefault(); fight(); }}>
                <input id="pvp-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))} placeholder="Friend's code (or leave empty)" aria-label="Friend's match code" autoCapitalize="characters" />
              </form>
            ) : <span className="ps-tag">Real player · same rating band</span>}
          </div>
        </section>
      </div>

      {!pvpEnabled && <p className="ps-msg">Live PvP needs online accounts, which this build of the game does not have. Play it at the website version of Cyber-Grid.</p>}
      {pvpEnabled && uid === null && <p className="ps-msg">Live PvP needs a free account so your rating is yours. <a className="primary sm" id="pvp-signin" href={SITE_SIGNIN}>Sign in or create an account</a></p>}
      {pvpEnabled && uid && !picked && <p className="ps-msg">Pick your frame.</p>}

      {canFight && (
        <button type="button" className="ps-ready" id="ps-ready" onClick={fight}>
          <span>Ready to fight</span><small>{how === 'quick' ? 'Tap to find a Rival' : code.trim().length >= 6 ? `Join ${code.trim()}` : 'Tap to get a code for your friend'}</small>
        </button>
      )}

      {board && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pb-title" onClick={() => setBoard(false)}>
          <div className="sheet wide scrolly" onClick={(e) => e.stopPropagation()}>
            <div className="gs-head"><h2 id="pb-title">PvP leaderboard</h2><button className="iconbtn" id="pb-close" aria-label="Close" onClick={() => setBoard(false)}>✕</button></div>
            {uid ? <PvpBoard rows={rows} me={profile.handle} /> : <p className="dim">Sign in to see the leaderboard.</p>}
          </div>
        </div>
      )}
      {lobby && deck && <PvpLobby how={lobby} handle={profile.handle} loadout={{ rig: deck.rig, neutrals: deck.neutrals }} onClose={() => setLobby(null)}
        onStart={(st) => { setLobby(null); onPlay({ mode: 'pvp', pvp: st }); }} />}
    </div>
  );
}
