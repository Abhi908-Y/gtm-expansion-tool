'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { call, type Run, type State, type Tab } from '../shared';
import AskPanel from './AskPanel';
import { runAutopilot, type Phase } from './autopilot';
import CompanyView from './CompanyView';
import CompetitorsView from './CompetitorsView';
import CountriesView from './CountriesView';
import Overview from './Overview';
import OutreachView from './OutreachView';
import StrategyView from './StrategyView';

const VobizCustomers = dynamic(() => import('../vobiz/VobizCustomers'), { loading: () => <p className="busy">Loading</p> });

const TABS: Tab[] = ['overview', 'company', 'countries', 'competitors', 'outreach', 'strategy'];
// The pinned Vobiz plan adds customer prospecting and partners, and shows the team's hand-written research beside the tool's.
const VOBIZ_TABS: Tab[] = ['overview', 'company', 'countries', 'competitors', 'customers', 'partners', 'outreach', 'strategy'];
const LABEL: Record<Tab, string> = { overview: 'Overview', company: 'Company', countries: 'Countries', competitors: 'Competitors', outreach: 'Outreach', strategy: 'Strategy', customers: 'Customer prospecting', partners: 'Partners and channels' };
const SOON = ['Apollo contacts', 'Gmail drafts'];

export default function Shell({ id, extra }: { id: string; extra?: Record<string, ReactNode> }) {
  const [st, setSt] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [phases, setPhases] = useState<Phase[]>([]);
  const [running, setRunning] = useState(false);
  const [lens, setLens] = useState<Partial<Record<Tab, 'project' | 'tool'>>>({});
  const stop = useRef(false);
  const autoStarted = useRef(false);

  const load = useCallback(async () => setSt(await call(`/api/plans/${id}`)), [id]);
  useEffect(() => {
    load().catch((e) => setErr(e.message));
    const fromHash = () => {
      const h = window.location.hash.slice(1) as Tab;
      if (VOBIZ_TABS.includes(h)) setTab(h);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [load]);

  const start = useCallback(async () => {
    if (running || !st) return;
    stop.current = false;
    setRunning(true);
    setErr('');
    try {
      await runAutopilot(id, st.gemini, setPhases, load, () => stop.current);
    } finally {
      setRunning(false);
      await load().catch(() => {});
    }
  }, [id, running, st, load]);

  // A plan that was just created opens with ?auto=1: begin the research straight away.
  useEffect(() => {
    if (!st || autoStarted.current || st.project.isSample) return;
    if (new URLSearchParams(window.location.search).get('auto') === '1') {
      autoStarted.current = true;
      history.replaceState(null, '', `${window.location.pathname}#overview`);
      start();
    }
  }, [st, start]);

  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, '', `#${t}`);
    window.scrollTo({ top: 0 });
  };
  const run: Run = async (label, fn) => {
    setBusy(label);
    setErr('');
    try {
      await fn();
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const post = (action: string, body: object = {}) => call(`/api/plans/${id}/${action}`, body);

  if (!st)
    return (
      <main className="shell" style={{ display: 'block' }}>
        {err ? <div className="stack" style={{ maxWidth: 520 }}><p className="note bad">{err}</p><Link href="/" className="btn">Back to the start</Link></div> : <p className="busy">Loading plan</p>}
      </main>
    );

  const p = st.project;
  const ro = !!p.isSample;
  const tabs = p.isVobiz ? VOBIZ_TABS : TABS;
  const comps = st.compete.rows;
  const status: Record<Tab, string> = {
    overview: '',
    company: p.profile ? 'done' : 'ready',
    countries: p.ranAt ? 'done' : 'ready',
    competitors: comps.length && comps.every((r) => r.analysed) ? 'done' : 'ready',
    outreach: st.outreach.accounts.some((a) => a.outreach) ? 'done' : 'ready',
    strategy: Object.keys(st.strategy.playbooks).length ? 'done' : 'ready',
    customers: '',
    partners: '',
  };
  const hasExtra = !!extra?.[tab];
  const showProject = hasExtra && (lens[tab] ?? 'project') === 'project';
  const shownBusy = running ? 'Researching in the background' : busy;
  const auto = { phases, running, start, stop: () => (stop.current = true) };
  const props = { st, post, run, busy: shownBusy, ro, go, auto };

  return (
    <div className="shell">
      <aside className="side">
        <div className="who">
          <h1>{p.company}</h1>
          <a className="small" href={`https://${p.website}`} target="_blank" rel="noopener noreferrer">{p.website}</a>
          {ro && <div style={{ marginTop: 6 }}><span className="pill warn">Example · read only</span></div>}
        </div>
        <nav aria-label="Plan steps">
          <div className="grp">Plan</div>
          {tabs.map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => go(t)} aria-current={tab === t ? 'page' : undefined}>
              <span className={`st ${status[t]}`} />{LABEL[t]}
            </button>
          ))}
          {!p.isVobiz && <div className="grp">Coming next</div>}
          {!p.isVobiz && SOON.map((s) => (
            <button key={s} disabled><span className="st" />{s}<span className="tag">Soon</span></button>
          ))}
        </nav>
        {shownBusy && <span className="busy">{shownBusy}…</span>}
      </aside>
      <main className="work">
        {ro && <div className="note warn">You are looking at the finished Vobiz example. <Link href="/#start">Start your own plan</Link> to run the steps yourself. You can still ask the assistant about it.</div>}
        {err && <div className="note bad" role="alert">{err}</div>}
        {hasExtra && tab !== 'partners' && (
          <div className="chips lens" role="tablist" aria-label="Which research">
            <button role="tab" aria-selected={showProject} className={`chip ${showProject ? 'on' : ''}`} onClick={() => setLens({ ...lens, [tab]: 'project' })}>Project research</button>
            <button role="tab" aria-selected={!showProject} className={`chip ${!showProject ? 'on' : ''}`} onClick={() => setLens({ ...lens, [tab]: 'tool' })}>Tool research</button>
          </div>
        )}
        {(showProject || tab === 'partners') && (
          <>
            <div className="pagehead" style={{ marginBottom: 14 }}><div><h1>{LABEL[tab]}</h1><p className="muted">Hand-written research from the project team, with sources.</p></div></div>
            {extra?.[tab]}
          </>
        )}
        {!showProject && tab === 'overview' && <Overview {...props} />}
        {!showProject && tab === 'company' && <CompanyView {...props} />}
        {!showProject && tab === 'countries' && <CountriesView {...props} />}
        {!showProject && tab === 'competitors' && <CompetitorsView {...props} />}
        {!showProject && tab === 'outreach' && <OutreachView {...props} />}
        {!showProject && tab === 'strategy' && <StrategyView {...props} />}
        {tab === 'customers' && <VobizCustomers />}
      </main>
      <AskPanel st={st} post={post} run={run} busy={shownBusy} screen={LABEL[tab]} planId={id} startResearch={start} />
    </div>
  );
}
