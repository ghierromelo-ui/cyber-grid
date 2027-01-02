// ─── Dev Updates: patch notes list and one page per update ───
import { useEffect, useState } from 'react';
import { RIGS } from '../engine';
import { RIG_COLOR } from '../app/rigInfo';
import { href } from './router';
import { UPDATES, fmtDate, updateById, type DevUpdate, type UpdateTag } from './updates';
import { still } from './media';
import { banner } from './pics';

const TAGS: UpdateTag[] = ['New frame', 'Balance', 'Feature', 'Patch', 'Website'];
const tagClass = (t: UpdateTag) => `x-tag t-${t.toLowerCase().replace(/\s+/g, '-')}`;
const color = (u: DevUpdate) => (u.rig ? RIG_COLOR[u.rig] : '#ffd84d');

export function UpdateCard({ u, wide = false }: { u: DevUpdate; wide?: boolean }) {
  return (
    <li className={`x-news rv ${wide ? 'wide' : ''}`} style={{ ['--rc' as string]: color(u) }}>
      <a href={href.update(u.id)} id={`upd-${u.id}`}>
        <span className="x-news-img"><img {...banner(u.image ?? still('clash'), '(max-width: 640px) 100vw, 400px')} alt="" loading="lazy" /></span>
        <span className="x-news-body">
          <span className="x-news-meta"><time dateTime={u.date}>{fmtDate(u.date)}</time><span className="x-ver">v{u.version}</span></span>
          <b>{u.title}</b>
          <span className="x-tags">{u.tags.map((t) => <i key={t} className={tagClass(t)}>{t}</i>)}</span>
          {wide && <p>{u.summary}</p>}
        </span>
      </a>
    </li>
  );
}

export function UpdatesIndex() {
  const [tag, setTag] = useState<UpdateTag | 'all'>('all');
  useEffect(() => { document.title = 'Dev Updates · Cyber-Grid'; }, []);
  const list = UPDATES.filter((u) => tag === 'all' || u.tags.includes(tag));
  return (
    <div className="x-wrap x-upd">
      <div className="x-filter" role="tablist" aria-label="Update type">
        {(['all', ...TAGS] as const).map((t) => (
          <button key={t} role="tab" id={`uf-${t.replace(/\s+/g, '-')}`} aria-selected={tag === t} className={tag === t ? 'on' : ''} onClick={() => setTag(t)}>{t === 'all' ? 'All updates' : t}</button>
        ))}
      </div>
      <ul className="x-news-list">{list.map((u) => <UpdateCard key={u.id} u={u} wide />)}</ul>
    </div>
  );
}

const DIR = { buff: '▲ Buff', nerf: '▼ Nerf', change: '● Change' };

export function UpdatePage({ id }: { id: string }) {
  const u = updateById(id)!;
  const i = UPDATES.indexOf(u);
  const newer = UPDATES[i - 1], older = UPDATES[i + 1];
  useEffect(() => { document.title = `v${u.version} ${u.title} · Dev Updates · Cyber-Grid`; }, [u]);
  return (
    <article className="x-note" style={{ ['--rc' as string]: color(u) }}>
      <header className="x-note-hero">
        <img {...banner(u.image ?? still('clash'))} alt="" />
        <span className="x-ch-shade" aria-hidden="true" />
        <div className="x-wrap x-note-hero-in">
          <a className="x-crumb" href={href.updates}>← All Dev Updates</a>
          <span className="x-news-meta"><time dateTime={u.date}>{fmtDate(u.date)}</time><span className="x-ver">Version {u.version}</span></span>
          <h1>{u.title}</h1>
          <span className="x-tags">{u.tags.map((t) => <i key={t} className={tagClass(t)}>{t}</i>)}</span>
        </div>
      </header>
      <div className="x-wrap x-note-body">
        <p className="x-note-sum">{u.summary}</p>
        <nav className="x-toc" aria-label="In this update">
          <b>In this update</b>
          {u.sections.map((s, n) => <a key={s.heading} href={`#sec-${n}`} onClick={(e) => { e.preventDefault(); document.getElementById(`sec-${n}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{s.heading}</a>)}
        </nav>
        {u.sections.map((s, n) => (
          <section key={s.heading} id={`sec-${n}`} className="x-note-sec">
            <h2>{s.heading}</h2>
            {s.items && <ul className="x-list">{s.items.map((t) => <li key={t}>{t}</li>)}</ul>}
            {s.balance && (
              <div className="x-bal">
                {s.balance.map((b) => (
                  <div key={b.card} className={`x-bal-row ${b.dir}`} style={{ ['--rc' as string]: b.rig ? RIG_COLOR[b.rig] : '#9aa3d6' }}>
                    <span className="x-bal-who">{b.rig ? <a href={href.character(b.rig)}>{RIGS[b.rig].name}</a> : 'All frames'}<b>{b.card}</b></span>
                    <span className="x-bal-ch"><s>{b.before}</s><i aria-hidden="true">→</i><em>{b.after}</em></span>
                    <span className="x-bal-dir">{DIR[b.dir]}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
        <nav className="x-note-nav" aria-label="More updates">
          {older ? <a href={href.update(older.id)}><small>← Older</small><b>v{older.version} · {older.title}</b></a> : <span />}
          {newer ? <a href={href.update(newer.id)} className="nx"><small>Newer →</small><b>v{newer.version} · {newer.title}</b></a> : <span />}
        </nav>
      </div>
    </article>
  );
}
