'use client';
import Link from 'next/link';
import VobizLogo from '../VobizLogo';
import { type ReactNode, useEffect, useMemo, useState } from 'react';

type Item = [step: string, text: string, status: 'done' | 'doing' | 'todo', note?: string];
type Checklist = { STEP_NAMES: Record<string, string>; ITEMS: Item[] };
const LABEL = { done: 'Done', doing: 'In progress', todo: 'Pending' } as const;

// Same order and numbering as the project page.
const STEPS: { id: string; n?: number; label: string; sub?: boolean }[] = [
  { id: 'product', n: 1, label: 'Product understanding' },
  { id: 'competitors', n: 2, label: 'Competitor intelligence' },
  { id: 'market', n: 3, label: 'Market research' },
  { id: 'middle-east', label: 'Middle East', sub: true },
  { id: 'europe', label: 'Europe', sub: true },
  { id: 'southeast-asia', label: 'Southeast Asia', sub: true },
  { id: 'target-markets', label: 'Final target markets', sub: true },
  { id: 'customers', n: 4, label: 'Customer prospecting' },
  { id: 'partners', n: 5, label: 'Channel partnerships' },
  { id: 'channels', n: 6, label: 'GTM channel discovery' },
  { id: 'outreach', n: 7, label: 'Outreach and research calls' },
  { id: 'playbook', n: 8, label: '90-day playbook' },
];
// pages that map to the brief's expected outputs, below the eight steps
const EXTRA = [
  { id: 'scorecard', label: 'Brief scorecard' },
];
// the events calendar sits in its own group, below the brief pages
const EVENTS = [{ id: 'events', label: 'Events calendar' }];
const WIDE = new Set(['customers', 'scorecard', 'partners', 'events']);

export default function HubShell({ nodes, checklist }: { nodes: Record<string, ReactNode>; checklist: Checklist }) {
  const [tab, setTab] = useState('customers');
  const [open, setOpen] = useState(false);
  const ids = useMemo(() => new Set([...STEPS, ...EXTRA, ...EVENTS].map((s) => s.id)), []);

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setTab(ids.has(h) ? h : 'customers');
      window.scrollTo({ top: 0 });
    };
    read();
    window.addEventListener('hashchange', read);
    return () => {
      window.removeEventListener('hashchange', read);
    };
  }, [ids]);

  const go = (id: string) => {
    setOpen(false);
    if (window.location.hash === `#${id}`) setTab(id);
    else window.location.hash = id;
  };

  const { ITEMS } = checklist;
  const stepStatus = (key: string) => {
    const list = ITEMS.filter((i) => i[0] === key);
    if (!list.length) return 'todo';
    if (list.every((i) => i[2] === 'done')) return 'done';
    return list.some((i) => i[2] !== 'todo') ? 'doing' : 'todo';
  };
  const statusOf = (id: string) => {
    if (id === 'market') {
      const s = ['middle-east', 'europe', 'southeast-asia'].map(stepStatus);
      return s.every((x) => x === 'done') ? 'done' : s.some((x) => x !== 'todo') ? 'doing' : 'todo';
    }
    return stepStatus(id);
  };
  const done = ITEMS.filter((i) => i[2] === 'done').length;
  const doing = ITEMS.filter((i) => i[2] === 'doing').length;
  const pct = Math.round(((done + doing * 0.5) / ITEMS.length) * 100);
  const summary = `${done} done, ${doing} in progress, ${ITEMS.length - done - doing} pending`;

  return (
    <div className={`hbs ${open ? 'open' : ''}`}>
      <aside className="hbs-side" id="hub-nav" aria-label="Project navigation">
        <div className="hbs-logo"><VobizLogo size={24} /></div>
        <h1 className="hbs-title">Vobiz AI International Expansion Strategy</h1>
        <p className="hbs-sub">Mesa Business Strategy Lab. Abhishek Yadav and Swapnil Bhatt</p>
        <div className="hbs-meter" aria-live="polite">
          <div className="hbs-meter-top"><span>Overall progress</span><strong>{pct}%</strong></div>
          <div className="hbs-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i className="d" style={{ width: `${(done / ITEMS.length) * 100}%` }} /><i className="p" style={{ width: `${(doing / ITEMS.length) * 50}%` }} /></div>
          <div className="small muted" style={{ marginTop: 5 }}>{summary}</div>
        </div>
        <div className="hbs-grp">Steps</div>
        <ul className="hbs-nav route">
          {STEPS.map((s) => (
            <li key={s.id} className={s.sub ? 'hbs-sublink' : ''}>
              <button className="hbs-link" aria-current={tab === s.id ? 'page' : undefined} onClick={() => go(s.id)}>
                {s.sub ? <span className={`hbs-dot ${statusOf(s.id) === 'todo' ? '' : statusOf(s.id)}`} title={LABEL[statusOf(s.id) as keyof typeof LABEL]} /> : <span className={`hbs-node ${statusOf(s.id) === 'todo' ? '' : statusOf(s.id)}`} title={LABEL[statusOf(s.id) as keyof typeof LABEL]}>{s.n}</span>}
                {s.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="hbs-grp">Against the brief</div>
        <ul className="hbs-nav">
          {EXTRA.map((s) => (
            <li key={s.id}>
              <button className="hbs-link" aria-current={tab === s.id ? 'page' : undefined} onClick={() => go(s.id)}>
                <span className="hbs-dot" />
                {s.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="hbs-grp">Events</div>
        <ul className="hbs-nav">
          {EVENTS.map((s) => (
            <li key={s.id}>
              <button className="hbs-link" aria-current={tab === s.id ? 'page' : undefined} onClick={() => go(s.id)}>
                <span className="hbs-dot" />
                {s.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="hbs-foot">
          <Link href="/p/vobiz">Open the tool’s full research →</Link>
          <Link href="/">← Plan for another company</Link>
        </div>
      </aside>
      <div className="hbs-scrim" onClick={() => setOpen(false)} />
      <main className="hbs-main">
        <button className="btn sm hbs-menu" aria-expanded={open} aria-controls="hub-nav" onClick={() => setOpen(!open)}>☰ All steps · {pct}%</button>
        {[...ids].map((id) => (
          <section key={id} className={`hbs-view ${WIDE.has(id) ? 'wide' : ''}`} hidden={tab !== id} aria-label={id}>
            {tab === id && (
              <>
                {id !== 'customers' && (
                  <div className="hb-content" style={{ marginBottom: 6 }}>
                    <p className="hb-kicker">{(() => { const s = STEPS.find((x) => x.id === id); return s ? (s.sub ? 'Step 3 · Market research' : `Step ${s.n}`) : id === 'events' ? 'Events' : 'Against the brief'; })()}</p>
                    <h1>{[...STEPS, ...EXTRA, ...EVENTS].find((x) => x.id === id)?.label}</h1>
                  </div>
                )}
                {nodes[id]}
              </>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
