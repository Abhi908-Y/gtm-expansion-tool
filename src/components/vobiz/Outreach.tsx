'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Crm, type Kind, type StageTab, KIND_LABEL, REGIONS, STAGES, STAGE_TABS, connectedLevel, dueDate, levelDate, levelOf, normName, reachedOn } from '@/crm/model';
import { saveFile } from '../download';
import { type Gmail, type Known, type Prefill, crmApi, localToday } from './api';
import CompanyWindow from './CompanyWindow';
import { EmailModal, LinkedInModal, WhatsAppModal } from './CrmModals';
import CrmSetup from './CrmSetup';
import AllRegionsDash from './AllRegionsDash';
import ApolloContacts from './ApolloContacts';
import { AddPanel, EditPanel, ImportPanel } from './Panels';
import Recheck from './Recheck';
import SharePanel from './SharePanel';
import { type Account, type Row, buildRows, sameCompany, signalLine, tabOf } from './rows';
import { trackerFile } from './tracker';

type Panel = null | { t: 'apollo' } | { t: 'share' } | { t: 'import' } | { t: 'add' } | { t: 'edit' } | { t: 'recheck' } | { t: 'email'; ids: string[]; step?: string } | { t: 'linkedin'; ids: string[]; step?: string } | { t: 'whatsapp'; ids: string[] };
const fmt = (iso: string) => (iso ? new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

export default function Outreach({ accounts, known }: { accounts: Account[]; known: Known }) {
  const today = localToday();
  const [sub, setSub] = useState<'table' | 'setup'>('table');
  const [crm, setCrm] = useState<Crm | null>(null);
  const [gmail, setGmail] = useState<Gmail | null>(null);
  const [apollo, setApollo] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [flag, setFlag] = useState('');
  const [region, setRegion] = useState<string>(REGIONS[0]);
  const ALL = 'All regions'; // every region together; buildRows counts each person once
  const only = region === ALL ? undefined : region;
  const [cat, setCat] = useState<'all' | Kind>('all');
  // 'li' and 'em' filter by channel (a LinkedIn step done, an email step done), so a first round done on LinkedIn is not mistaken for email
  const [tab, setTab] = useState<StageTab | 'li' | 'em'>('all');
  const [sector, setSector] = useState('');
  const [onlyNew, setOnlyNew] = useState(false);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(100); // rows drawn per category: drawing all of them made the page slow
  useEffect(() => setLimit(100), [region, tab, cat, sector, onlyNew, q]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<Panel>(null);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [sync, setSync] = useState<{ at: string; note: string } | null>(null);
  const syncing = useRef(false);

  const [loadedAt, setLoadedAt] = useState('');
  const [viewOnly, setViewOnly] = useState(false);
  const idle = useRef(true); // false while a request or a panel is open, so the 5-minute reload never replaces what you are working on

  const refresh = useCallback(async () => {
    const r = await crmApi('load');
    setCrm(r.crm);
    setLoadedAt(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    setGmail(r.gmail);
    setApollo(!!r.apollo);
    setViewOnly(!!r.viewOnly);
    return r as { crm: Crm; gmail: Gmail };
  }, []);

  /** Reads replies to the emails sent from here. Runs on open, every five minutes while the page is open, and on the button. */
  const syncNow = useCallback(async (quiet = false) => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      const r = await crmApi('sync');
      setSync({ at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), note: r.replied || r.bounced ? `${r.replied} new ${r.replied === 1 ? 'reply' : 'replies'}${r.bounced ? `, ${r.bounced} bounced` : ''}` : 'no new replies' + (r.limited ? ' so far (Gmail’s per-minute limit was reached; the rest are checked in 5 minutes)' : r.failed ? ` (${r.failed} ${r.failed === 1 ? 'thread' : 'threads'} could not be read; tries again next time)` : '') });
      if (r.replied || r.bounced) await refresh();
    } catch (e) {
      if (!quiet) setErr((e as Error).message);
      setSync({ at: '', note: (e as Error).message });
    } finally {
      syncing.current = false;
    }
  }, [refresh]);

  useEffect(() => {
    refresh()
      .then((r) => { if (r.gmail.connected) return syncNow(true); })
      .catch((e) => setErr(e.message));
    const g = new URLSearchParams(window.location.search).get('gmail');
    if (g) {
      setFlag(g);
      setSub('setup');
      history.replaceState(null, '', `${window.location.pathname}#customers`);
    }
    // every 5 minutes while the tab is open: reload the list (changes made elsewhere, such as a teammate or another browser), then read replies
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (idle.current) refresh().catch(() => {});
      syncNow(true);
    }, 5 * 60 * 1000);
    return () => {
      clearInterval(t);
    };
  }, [refresh, syncNow]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // accounts the recheck found are part of the list, tagged New until you have seen them
  const all = useMemo<Account[]>(() => [...accounts, ...(crm?.found ?? []).map((f) => ({ region: f.region, kind: f.kind, sector: f.sector, industry: f.sector, company: f.company, country: f.country, profile: f.what, website: f.website, signal: f.signal ?? '', strength: 'medium' as const, strengthLabel: f.via === 'apollo' ? 'Found in Apollo' : 'Found by recheck', source: f.via === 'apollo' ? 'found-apollo' : 'found-web', sourceUrl: f.sourceUrl, quote: f.quote, isNew: !f.seen, foundId: f.id }))], [accounts, crm?.found]);
  const regionCount = useMemo(() => (crm ? Object.fromEntries([...REGIONS, ALL].map((r) => [r, buildRows(all, crm, r === ALL ? undefined : r).length])) : {}) as Record<string, number>, [all, crm]);
  const signalFor = useCallback((company: string) => { const a = all.find((x) => sameCompany(x.company, company)); return a ? signalLine(a) : ''; }, [all]);

  const regionRows = useMemo(() => (crm ? buildRows(all, crm, only) : []), [all, crm, only]);
  const base = regionRows.filter((r) => (cat === 'all' || r.kind === cat) && (!sector || r.sector === sector) && (!onlyNew || r.isNew) && (!q || `${r.company} ${r.lead?.name ?? ''} ${r.sector}`.toLowerCase().includes(q.toLowerCase())));
  const inTab = (r: Row, t: StageTab | 'li' | 'em') => t === 'all' || (t === 'li' || t === 'em' ? !!r.lead && reachedOn(r.lead, crm!.sequences, t === 'li' ? 'linkedin' : 'email') : tabOf(r, crm!) === t);
  const tabCount = (t: StageTab | 'li' | 'em') => base.filter((r) => inTab(r, t)).length;
  const rows = crm ? base.filter((r) => inTab(r, tab)) : [];
  const sectors = [...new Set(regionRows.filter((r) => cat === 'all' || r.kind === cat).map((r) => r.sector))].sort();
  const newCount = (crm?.found ?? []).filter((f) => !f.seen && (!only || f.region === only)).length;

  const people = regionRows.filter((r) => r.lead);
  const companies = new Set(regionRows.map((r) => normName(r.company))).size;
  const reached = (n: number) => people.filter((r) => connectedLevel(r.lead!, crm!.sequences) >= n).length;
  const replied = people.filter((r) => r.lead!.reply || ['replied', 'meeting', 'pilot', 'won'].includes(r.lead!.stage)).length;
  const meetings = people.filter((r) => ['meeting', 'pilot', 'won'].includes(r.lead!.stage)).length;
  const withEmail = people.filter((r) => r.lead!.email).length;
  const onLinkedIn = people.filter((r) => reachedOn(r.lead!, crm!.sequences, 'linkedin')).length;
  const onEmail = people.filter((r) => reachedOn(r.lead!, crm!.sequences, 'email')).length;

  idle.current = !busy && !panel && !open;
  const selRows = regionRows.filter((r) => sel.has(r.key));
  const ids = selRows.flatMap((r) => (r.lead ? [r.lead.id] : []));
  const allOn = rows.length > 0 && rows.every((r) => sel.has(r.key));
  const toggle = (id: string) => setSel((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set(s).add(id)));
  const nextStep = (l: NonNullable<Row['lead']>, channel: 'email' | 'linkedin') => crm!.sequences[l.kind].find((s) => s.channel === channel && !l.done[s.id]);
  const openRow = rows.find((r) => r.key === open) ?? regionRows.find((r) => r.key === open);

  const section = (kind: Kind) => {
    const list = rows.filter((r) => r.kind === kind);
    if (!list.length && cat !== 'all' && cat !== kind) return null;
    return (
      <>
        <div className="cat"><h2>{kind === 'partner' ? 'Partner category' : 'Customer category'} <span className="sub" style={{ fontWeight: 500 }}>· {KIND_LABEL[kind]} · {list.length}</span></h2><span className="sub">Channel fit: {kind === 'partner' ? 'they resell or build on Vobiz' : 'they buy and call at scale'}</span></div>
        {list.length === 0 ? <div className="note warn small">Nothing here for these filters.</div> : (
          <div className="card scroll">
            <table className="otable" style={{ minWidth: 1220 }}>
              <thead><tr><th /><th>Company</th><th>Signals: why they fit</th><th>Channel fit</th><th>Contact</th><th>Email</th><th>LinkedIn</th><th>Level</th><th>Outreach</th><th>Reply</th></tr></thead>
              <tbody>{list.slice(0, limit).map((r) => rowView(r))}</tbody>
            </table>
            {list.length > limit && <button className="linkbtn" style={{ margin: 12 }} onClick={() => setLimit(limit + 100)}>Show 100 more ({list.length - limit} not shown)</button>}
          </div>
        )}
      </>
    );
  };

  function rowView(r: Row) {
    const l = r.lead;
    const lv = (n: 1 | 2 | 3) => (l ? (levelDate(l, crm!.sequences, n) ? 'done' : connectedLevel(l, crm!.sequences) === n - 1 && l.startedAt ? 'next' : '') : '');
    const e = l && nextStep(l, 'email');
    const li = l && nextStep(l, 'linkedin');
    const emailDone = l ? crm!.sequences[l.kind].filter((s) => s.channel === 'email' && l.done[s.id]) : [];
    const liDone = l ? crm!.sequences[l.kind].filter((s) => s.channel === 'linkedin' && l.done[s.id]) : [];
    const hasDraft = !!l && (Object.keys(l.drafts ?? {}).length > 0 || Object.values(l.done).some((d) => d.how === 'draft'));
    const next = l && l.startedAt ? crm!.sequences[l.kind].filter((s) => !l.done[s.id]).map((s) => ({ s, d: dueDate(l, s) })).sort((a, b) => a.d.localeCompare(b.d))[0] : undefined;
    const reply = !l || connectedLevel(l, crm!.sequences) === 0 ? { t: 'Not contacted', c: '', sub: '' } : l.bounced ? { t: 'Bounced', c: 'bad', sub: 'Fix the address' } : l.reply ? { t: 'Replied', c: 'good', sub: `${fmt(l.reply.at.slice(0, 10))}: ${l.reply.snippet.slice(0, 50)}` } : { t: 'No reply', c: 'warn', sub: next ? `${levelLabel(levelOf(next.s))} due ${fmt(next.d)}` : '' };
    return (
      <tr key={r.key} className={l?.reply ? 'hl' : ''}>
        <td><input type="checkbox" aria-label={`Select ${r.company}${l ? `, ${l.name}` : ''}`} checked={sel.has(r.key)} onChange={() => toggle(r.key)} /></td>
        <td><button className="linkbtn" onClick={() => setOpen(r.key)}><b>{r.company}</b></button>{r.isNew && <span className="pill good" style={{ marginLeft: 6 }}>New</span>}<div className="sub">{r.country || '–'} · {r.sector || 'Sector to set'}</div></td>
        <td>{r.signals.length ? r.signals.map((s, i) => <span className="sig" key={i}>{s.href ? <a href={s.href} target="_blank" rel="noopener noreferrer">{s.text}</a> : s.text}</span>) : <span className="faint">No signal on file</span>}</td>
        <td><span className={`pill ${r.kind === 'partner' ? 'info' : 'good'}`}>{r.kind === 'partner' ? 'Partner channel' : 'Customer channel'}</span><div className="sub">{r.strengthLabel}</div></td>
        <td>{l ? <>{l.name}<div className="sub">{l.title}</div></> : <button className="linkbtn" onClick={() => setOpen(r.key)}>{apollo && r.website ? 'Find contacts' : 'Add a person'}</button>}</td>
        <td className="nw">{l?.email ? <>{l.email}<div><span className={`pill ${l.emailStatus === 'Verified' ? 'good' : 'warn'}`}>{l.emailStatus || 'Unverified'}</span></div></> : <span className="faint">{l ? 'No email' : '–'}</span>}</td>
        <td className="nw">{l?.linkedin ? <a href={l.linkedin.startsWith('http') ? l.linkedin : `https://${l.linkedin}`} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a> : <span className="faint">{l ? 'None' : '–'}</span>}</td>
        <td><span className="lv"><i className={lv(1)}>L1</i><i className={lv(2)}>L2</i><i className={lv(3)}>L3</i></span></td>
        <td>
          {l ? (
            <div className="acts">
              <button className={`act ${hasDraft ? 'draft' : 'go'}`} onClick={() => setOpen(r.key)}>{hasDraft ? 'Draft ready' : 'Write draft'}</button>
              {l.email ? (e ? <button className="act go" disabled={busy} onClick={() => setPanel({ t: 'email', ids: [l.id], step: e.id })}>Send email</button> : <span className="act sent">{emailDone.length ? `Sent ${fmt(l.done[emailDone.at(-1)!.id].at.slice(0, 10))}` : 'No email step'}</span>) : <span className="act">No email</span>}
              {l.linkedin ? (li ? <button className="act go" disabled={busy} onClick={() => setPanel({ t: 'linkedin', ids: [l.id], step: li.id })}>Send LinkedIn</button> : <span className="act sent">{liDone.length ? `Sent ${fmt(l.done[liDone.at(-1)!.id].at.slice(0, 10))}` : 'No LinkedIn step'}</span>) : null}
            </div>
          ) : <span className="faint">–</span>}
        </td>
        <td><span className={`pill ${reply.c}`}>{reply.t}</span><div className="sub">{reply.sub}</div></td>
      </tr>
    );
  }

  return (
    <div className="crm">
      <div className="top">
        <div>
          <div className="kicker">Step 4 · Customer prospecting</div>
          <h1 className="h1">Outreach CRM</h1>
        </div>
        <div className="row">
          {loadedAt && <span className="sub">● Live · updated {loadedAt}, refreshes every 5 min</span>}
          {gmail?.connected ? <span className="pill good"><i className="dot" />Gmail connected: {gmail.email}</span> : <button className="btn sm" onClick={() => setSub('setup')}>{gmail?.configured ? 'Connect Gmail' : 'Set up Gmail'}</button>}
          {gmail?.connected && <><span className="sub">{sync ? (sync.at ? `Replies read ${sync.at}: ${sync.note}` : sync.note) : 'Reading replies…'}</span><button className="btn sm" onClick={() => syncNow()}>Sync now</button></>}
          <button className="btn sm" onClick={() => setPanel({ t: 'recheck' })}>Recheck for new customers</button>
          <button className="btn sm" onClick={() => setPanel({ t: 'share' })}>{crm?.shareToken ? 'Sharing: on' : 'Share progress'}</button>
          <button className="btn primary" disabled={!crm} onClick={() => crm && saveFile(trackerFile(crm, all))}>Download Excel</button>
        </div>
      </div>
      <div className="crm-tabs" role="tablist">
        {([['table', 'Outreach'], ['setup', 'Templates and Gmail']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={sub === id} className={`chip ${sub === id ? 'on' : ''}`} onClick={() => setSub(id)}>{label}</button>)}
        <button className="btn sm" onClick={() => setPanel({ t: 'import' })}>Import from Apollo (CSV)</button>
        <button className="btn sm" onClick={() => setPanel({ t: 'add' })}>Add a person</button>
      </div>
      {viewOnly && <div className="note info" role="status" style={{ marginBottom: 10 }}><b>View-only.</b> You are seeing the team’s live Outreach CRM. Sending email and making changes are switched off on this link.</div>}
      {err && <div className="note bad" role="alert" style={{ marginBottom: 10 }}>{err}</div>}
      {msg && <div className="note info" role="status" style={{ marginBottom: 10 }}>{msg}</div>}

      {sub === 'setup' && (crm ? <CrmSetup crm={crm} gmail={gmail} reload={async () => void (await refresh())} flag={flag} /> : <p className="busy">Loading</p>)}

      {sub === 'table' && (!crm ? (err ? null : <p className="busy">Loading your outreach list</p>) : (
        <>
          <div className="tabs" role="tablist" aria-label="Region">
            {[...REGIONS, ALL].map((r) => <button key={r} role="tab" aria-selected={region === r} className={`tab ${region === r ? 'on' : ''}`} onClick={() => { setRegion(r); setTab('all'); setSector(''); setSel(new Set()); }}>{r}<span>{regionCount[r]}</span></button>)}
          </div>

          {newCount > 0 && (
            <div className="note info" style={{ margin: '0 0 12px' }}>
              <b>{newCount} new {newCount === 1 ? 'account' : 'accounts'}</b> found by the last recheck in {only ?? 'all regions'}.{' '}
              <button className="linkbtn" onClick={() => setOnlyNew(!onlyNew)}>{onlyNew ? 'Show everything' : 'Show only the new ones'}</button> ·{' '}
              <button className="linkbtn" onClick={() => act(() => crmApi('foundSeen', { ids: (crm.found ?? []).filter((f) => !only || f.region === only).map((f) => f.id) }))}>Mark all as seen</button>
            </div>
          )}

          {region === ALL && <AllRegionsDash companies={companies} contacts={people.length} level1={reached(1)} level2={reached(2)} replied={replied} linkedin={onLinkedIn} email={onEmail} repliesByRegion={REGIONS.map((g) => [g, people.filter((r) => r.region === g && (r.lead!.reply || ['replied', 'meeting', 'pilot', 'won'].includes(r.lead!.stage))).length])} />}

          <div className="stats">
            {[['Companies', companies], ['People with email', withEmail], ['Reached on LinkedIn', onLinkedIn], ['Emailed', onEmail], ['Level 1 connected', reached(1)], ['Level 2 connected', reached(2)], ['Level 3 connected', reached(3)], ['Replied', replied], ['Meetings', meetings]].map(([k, v]) => <div className="stat" key={String(k)}><b>{v}</b><span>{k}</span></div>)}
          </div>

          <div className="tabs stage" role="tablist" aria-label="Connection stage">
            {[...STAGE_TABS, { id: 'li', label: 'Reached on LinkedIn' }, { id: 'em', label: 'Emailed' }].map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id as typeof tab)}>{t.label}<span>{tabCount(t.id as typeof tab)}</span></button>)}
          </div>

          <div className="filters">
            <div className="seg" role="group" aria-label="Category">
              {([['all', 'All'], ['partner', 'Partner'], ['enterprise', 'Customer']] as const).map(([id, label]) => <button key={id} aria-pressed={cat === id} className={cat === id ? 'on' : ''} onClick={() => { setCat(id); setSector(''); }}>{label} {regionRows.filter((r) => id === 'all' || r.kind === id).length}</button>)}
            </div>
            <select aria-label="Sector" value={sector} onChange={(e) => setSector(e.target.value)}><option value="">All sectors</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select>
            <input type="search" className="field" placeholder="Search company or person" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
            <span className="sub">{rows.length} shown</span>
          </div>

          {sel.size > 0 && (
            <div className="crm-bar" role="region" aria-label="Actions for the selected people">
              <b>{selRows.length} {selRows.length === 1 ? 'company' : 'companies'} selected</b><span className="sub">{ids.length} {ids.length === 1 ? 'person' : 'people'}</span>
              <button className="btn sm primary" disabled={busy || !apollo} title={apollo ? '' : 'Add your Apollo key first'} onClick={() => setPanel({ t: 'apollo' })}>Get contacts through Apollo…</button>
              <button className="btn sm primary" disabled={busy || !ids.length} title="Writes each person’s first email, LinkedIn connection note and LinkedIn message from what we know about their company. You can edit any of them before sending." onClick={() => act(async () => {
                setMsg('Writing…');
                let n = 0;
                const why: Record<string, number> = {};
                for (let i = 0; i < ids.length; i += 6) {
                  const r = await crmApi('draftBatch', { ids: ids.slice(i, i + 6) });
                  n += r.drafted;
                  for (const x of r.results) if (x.status === 'skipped') why[x.note] = (why[x.note] ?? 0) + 1;
                  setMsg(`Writing… ${Math.min(i + 6, ids.length)} of ${ids.length}`);
                }
                setMsg(`${n} people’s emails and LinkedIn messages written from company signals. ${Object.entries(why).map(([k, v]) => `${v}: ${k}`).join('; ')}. Open a company to read or edit them.`);
              })}>Write from signals</button>
              <button className="btn sm" disabled={busy || !ids.length} onClick={() => act(() => crmApi('start', { ids, date: today }))}>Start sequence (day 1 = today)</button>
              <button className="btn sm" disabled={busy || !ids.length} onClick={() => setPanel({ t: 'email', ids })}>Send email…</button>
              <button className="btn sm" disabled={busy || !ids.length} onClick={() => setPanel({ t: 'linkedin', ids })}>LinkedIn messages…</button>
              <button className="btn sm" disabled={busy || !ids.length} onClick={() => setPanel({ t: 'whatsapp', ids })}>WhatsApp…</button>
              <select aria-label="Set stage" value="" disabled={busy || !ids.length} onChange={(e) => e.target.value && act(() => crmApi('update', { ids, patch: { stage: e.target.value } }))}><option value="">Set stage…</option>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
              <button className="btn sm" disabled={busy || !ids.length} onClick={() => setPanel({ t: 'edit' })}>Set type or sector…</button>
              {sure ? <><button className="btn sm" style={{ color: 'var(--bad)' }} disabled={busy || !ids.length} onClick={() => act(async () => { await crmApi('remove', { ids }); setSel(new Set()); setSure(false); })}>Yes, remove {ids.length}</button><button className="btn sm ghost" onClick={() => setSure(false)}>Keep</button></> : <button className="btn sm ghost" disabled={!ids.length} onClick={() => setSure(true)}>Remove…</button>}
              <button className="btn sm ghost" onClick={() => setSel(new Set())}>Clear</button>
            </div>
          )}
          {rows.length > 0 && <label className="row small muted" style={{ gap: 6, margin: '0 0 8px' }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.key)))} /> Select all {rows.length} shown</label>}

          {section('partner')}
          {section('enterprise')}
          <p className="sub" style={{ margin: '14px 0 0' }}>Press a company name to open its window: timeline, reply, draft and rubric. Send email and Send LinkedIn log the step as sent. Replies in Gmail appear in the Reply column on their own.</p>
          {crm.leads.length === 0 && <div className="note warn" style={{ marginTop: 10 }}>No people yet. Use <b>Import from Apollo (CSV)</b> above to load your contacts, or open a company and add or find one.</div>}
        </>
      ))}

      {crm && openRow && <CompanyWindow row={openRow} crm={crm} gmail={gmail} apollo={apollo} signalFor={signalFor} onClose={() => setOpen('')} reload={async () => void (await refresh())} openEmail={(id, step) => setPanel({ t: 'email', ids: [id], step })} openLinkedIn={(id, step) => setPanel({ t: 'linkedin', ids: [id], step })} addPerson={(p) => { setPrefill(p); setPanel({ t: 'add' }); }} />}

      {panel?.t === 'import' && <ImportPanel known={known} signalFor={signalFor} onClose={() => setPanel(null)} onDone={async (m) => { setPanel(null); await refresh(); setMsg(m); }} />}
      {panel?.t === 'add' && <AddPanel prefill={prefill} onClose={() => { setPanel(null); setPrefill(null); }} onDone={async () => { setPanel(null); setPrefill(null); await refresh(); }} />}
      {panel?.t === 'edit' && crm && <EditPanel ids={ids} sectors={sectors} onClose={() => setPanel(null)} onDone={async () => { setPanel(null); await refresh(); }} />}
      {panel?.t === 'email' && crm && <EmailModal crm={crm} gmail={gmail} ids={panel.ids} step={panel.step} onClose={() => setPanel(null)} reload={async () => void (await refresh())} goSetup={() => { setPanel(null); setSub('setup'); }} />}
      {panel?.t === 'linkedin' && crm && <LinkedInModal crm={crm} ids={panel.ids} step={panel.step} onClose={() => setPanel(null)} reload={async () => void (await refresh())} />}
      {panel?.t === 'whatsapp' && crm && <WhatsAppModal crm={crm} ids={panel.ids} onClose={() => setPanel(null)} reload={async () => void (await refresh())} />}
      {panel?.t === 'apollo' && crm && <ApolloContacts rows={selRows} onClose={() => setPanel(null)} reload={async () => void (await refresh())} />}
      {panel?.t === 'share' && crm && <SharePanel token={crm.shareToken} onClose={() => setPanel(null)} reload={async () => void (await refresh())} />}
      {panel?.t === 'recheck' && crm && <Recheck crm={crm} region={only ?? REGIONS[0]} apollo={apollo} counts={Object.fromEntries(REGIONS.map((r) => [r, new Set(buildRows(all, crm, r).map((x) => normName(x.company))).size]))} onClose={() => setPanel(null)} reload={async () => void (await refresh())} />}
    </div>
  );
}

const levelLabel = (n: number) => `Level ${n}`;
