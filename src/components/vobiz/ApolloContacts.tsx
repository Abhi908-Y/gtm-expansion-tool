'use client';
import { useRef, useState } from 'react';
import { crmApi } from './api';
import type { Row } from './rows';

type Result = { company: string; added: number; note: string };

/** Gets contacts for many companies at once. Searching for the people is free; each email Apollo gives uses credits, so the user allows it first. */
export default function ApolloContacts({ rows, onClose, reload }: { rows: Row[]; onClose: () => void; reload: () => Promise<void> }) {
  const [per, setPer] = useState(2);
  const [again, setAgain] = useState(false);
  const [ok, setOk] = useState(false);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [i, setI] = useState(0);
  const [added, setAdded] = useState(0);
  const [credits, setCredits] = useState(0);
  const [notes, setNotes] = useState<Result[]>([]);
  const [err, setErr] = useState('');
  const stop = useRef(false);

  const todo = rows.filter((r) => again || !r.lead);
  const seen = new Set<string>();
  const companies = todo.filter((r) => (seen.has(r.company) ? false : (seen.add(r.company), true)));
  const noSite = companies.filter((r) => !r.website).length;
  const most = companies.length * per + noSite;

  const start = async () => {
    stop.current = false;
    setRunning(true);
    setDone(false);
    setErr('');
    let a = 0;
    let c = 0;
    const bad: Result[] = [];
    try {
      for (let n = 0; n < companies.length && !stop.current; n += 6) {
        const batch = companies.slice(n, n + 6);
        const r = await crmApi('apolloContacts', { per, companies: batch.map((x) => ({ company: x.company, website: x.website, kind: x.kind, region: x.region, sector: x.sector, country: x.country, signal: x.signals.find((s) => !s.text.startsWith('“'))?.text })) });
        a += r.added;
        c += r.credits;
        bad.push(...(r.results as Result[]).filter((x) => !x.added));
        setAdded(a);
        setCredits(c);
        setNotes([...bad]);
        setI(Math.min(companies.length, n + 6));
        if (r.added) await reload();
        if (r.limited) {
          setErr('Apollo says too many requests, so the run stopped. Wait a minute and run it again on the rest.');
          break;
        }
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setRunning(false);
      setDone(true);
      await reload();
    }
  };

  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Get contacts through Apollo">
      <div className="crm-box">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17 }}>Get contacts through Apollo</h2><button className="btn sm ghost" onClick={onClose} disabled={running} aria-label="Close">✕</button></div>
        <p className="muted small">For each selected company, Apollo is searched for the people we sell to (founders, CTOs, heads of operations). Finding them is free. Getting each person’s email uses Apollo credits.</p>
        <div className="note info small">
          <b>{companies.length}</b> {companies.length === 1 ? 'company' : 'companies'} will be searched{rows.length - todo.length > 0 ? ` (${rows.length - todo.length} selected already have a contact and are skipped)` : ''}.
          {' '}It will use <b>up to {most} Apollo credits</b>: one per email{noSite ? `, plus one for each of the ${noSite} that have no website on file` : ''}.
        </div>
        <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
          <label className="small muted">People per company<select value={per} onChange={(e) => setPer(Number(e.target.value))} disabled={running}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label>
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} disabled={running} />Also companies that already have a contact</label>
        </div>
        <label className="row small" style={{ gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} disabled={running} /><span><b>I allow this to use my Apollo credits</b> (up to {most}). Nothing is emailed: it only adds people to the list.</span></label>
        {(running || done) && (
          <div className="stack" style={{ gap: 4 }}>
            <div className="bar" role="progressbar" aria-valuenow={i} aria-valuemin={0} aria-valuemax={companies.length}><i style={{ width: `${(i / Math.max(1, companies.length)) * 100}%` }} /></div>
            <div className="small">{running ? `Searching… ${i} of ${companies.length}.` : stop.current ? 'Stopped.' : 'Finished.'} <b>{added}</b> {added === 1 ? 'person' : 'people'} added; about {credits} credits used.</div>
            {notes.length > 0 && <details className="small muted"><summary>{notes.length} {notes.length === 1 ? 'company' : 'companies'} gave nobody</summary><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{notes.slice(0, 30).map((n, k) => <li key={k}>{n.company}: {n.note}</li>)}</ul></details>}
          </div>
        )}
        {err && <div className="note bad small" role="alert">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          {running ? <button className="btn" onClick={() => (stop.current = true)}>Stop after this batch</button> : <button className="btn" onClick={onClose}>{done ? 'Done' : 'Cancel'}</button>}
          {!running && <button className="btn primary" disabled={!ok || !companies.length} onClick={start}>{done ? 'Run again' : `Get contacts for ${companies.length}`}</button>}
        </div>
      </div>
    </div>
  );
}
