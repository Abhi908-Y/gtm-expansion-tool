'use client';
import { useRef, useState } from 'react';
import type { Crm } from '@/crm/model';
import { REGIONS } from '@/crm/model';
import { TARGET_PER_REGION, recheckPlan } from '@/vobiz/groups';
import { call } from '../shared';
import { crmApi } from './api';

type Source = 'apollo' | 'ai' | 'web';
const SOURCES: { id: Source; label: string; note: string; paid: boolean; secs: number }[] = [
  { id: 'apollo', label: 'Apollo company search', note: 'Fast. About one credit per search of up to 100 companies.', paid: true, secs: 60 },
  { id: 'ai', label: 'Apollo AI assistant', note: 'Apollo’s own AI finds relevant companies. Slow (2 to 3 minutes a check). Credits vary. It is told to search only.', paid: true, secs: 170 },
  { id: 'web', label: 'Web research', note: 'Google search across company sites. Slower, no Apollo credits.', paid: false, secs: 100 },
];
type Progress = { i: number; total: number; label: string; added: number; dropped: number; known: number; failed: string[]; by: Record<string, number> };

/** Goes looking for companies that are not on the list, from several sources, and keeps only the ones a page of their own website backs up. */
export default function Recheck({ crm, region, apollo, counts, onClose, reload }: { crm: Crm; region: string; apollo: boolean; counts: Record<string, number>; onClose: () => void; reload: () => Promise<void> }) {
  const [reg, setReg] = useState(region);
  const [scope, setScope] = useState<'both' | 'partner' | 'enterprise'>('both');
  const [depth, setDepth] = useState<'quick' | 'full'>('quick');
  const [src, setSrc] = useState<Record<Source, boolean>>({ apollo: apollo, ai: apollo, web: true });
  const [toTarget, setToTarget] = useState(true);
  const [allow, setAllow] = useState(false);
  const [run, setRun] = useState<Progress | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [comp, setComp] = useState<{ busy: boolean; msg: string }>({ busy: false, msg: '' });
  const stop = useRef(false);

  const chosen = SOURCES.filter((s) => src[s.id] && (apollo || !s.paid));
  const paid = chosen.some((s) => s.paid);
  const plan = recheckPlan(reg, scope, depth);
  const tasks = plan.flatMap((s) => chosen.map((c) => ({ ...s, src: c.id, label: `${s.label} · ${c.label}` })));
  const minutes = Math.max(1, Math.round((plan.length * chosen.reduce((t, s) => t + s.secs, 0)) / 3 / 60));
  const short = Math.max(0, TARGET_PER_REGION - (counts[reg] ?? 0));
  const last = crm.lastCheck?.[reg];

  const start = async () => {
    stop.current = false;
    setRunning(true);
    setDone(false);
    const base = counts[reg] ?? 0;
    const p: Progress = { i: 0, total: tasks.length, label: '', added: 0, dropped: 0, known: 0, failed: [], by: {} };
    setRun({ ...p });
    // three checks at a time; results are added one request at a time so nothing overwrites anything
    let adding: Promise<void> = Promise.resolve();
    const queue = [...tasks];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let t = queue.shift(); t && !stop.current; t = queue.shift()) {
          if (toTarget && base + p.added >= TARGET_PER_REGION) break; // the region is full
          p.label = t.label;
          setRun({ ...p });
          try {
            const r = await crmApi('recheck', { region: reg, country: t.country, group: t.group, mode: t.src });
            p.dropped += r.dropped;
            p.known += r.known ?? 0;
            if (r.found.length) {
              adding = adding
                .then(async () => {
                  const x = await crmApi('foundAdd', { region: reg, found: r.found });
                  p.added += x.added;
                  p.by[t.src] = (p.by[t.src] ?? 0) + x.added;
                  setRun({ ...p, by: { ...p.by } });
                  await reload(); // new rows show up as it goes
                })
                .catch((e) => void p.failed.push(`Saving: ${(e as Error).message}`));
            }
          } catch (e) {
            p.failed.push(`${t.label}: ${(e as Error).message}`);
          }
          p.i++;
          setRun({ ...p, by: { ...p.by } });
        }
      }),
    );
    await adding;
    await crmApi('foundAdd', { region: reg, found: [] }).catch(() => {}); // records when this region was last checked
    setRunning(false);
    setDone(true);
    await reload();
  };

  const competitors = async () => {
    setComp({ busy: true, msg: '' });
    try {
      const r = await call('/api/plans/vobiz/discover', {});
      setComp({ busy: false, msg: r.added ? `${r.added} new competitor ${r.added === 1 ? 'suggestion' : 'suggestions'} to review.` : 'No new competitors found.' });
    } catch (e) {
      setComp({ busy: false, msg: (e as Error).message });
    }
  };

  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Recheck for new customers">
      <div className="crm-box">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17 }}>Recheck for new customers</h2><button className="btn sm ghost" onClick={onClose} disabled={running} aria-label="Close">✕</button></div>
        <p className="muted small">Looks for companies that are not on your list, country by country, in several places at once. <b>A company is only added when its own website opens, its name is on it, and a sentence copied from that page shows it fits.</b> Everything added is tagged New.</p>
        <div className="small muted">{REGIONS.map((r) => `${r}: ${counts[r] ?? 0} of ${TARGET_PER_REGION}`).join(' · ')}</div>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <label className="small muted">Region<select value={reg} onChange={(e) => setReg(e.target.value)} disabled={running}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="small muted">Look for<select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} disabled={running}><option value="both">Partners and customers</option><option value="partner">Partners only</option><option value="enterprise">Customers only</option></select></label>
          <label className="small muted">How deep<select value={depth} onChange={(e) => setDepth(e.target.value as typeof depth)} disabled={running}><option value="quick">Quick: partners, banks, real estate, automotive</option><option value="full">Full: every sector</option></select></label>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <b className="small">Where to look</b>
          {SOURCES.map((s) => (
            <label key={s.id} className="row small" style={{ gap: 8, alignItems: 'flex-start', opacity: s.paid && !apollo ? 0.5 : 1 }}>
              <input type="checkbox" checked={src[s.id] && (apollo || !s.paid)} disabled={running || (s.paid && !apollo)} onChange={(e) => setSrc({ ...src, [s.id]: e.target.checked })} />
              <span><b>{s.label}</b> <span className="muted">{s.note}</span>{s.paid && !apollo ? ' Needs the Apollo key.' : ''}</span>
            </label>
          ))}
        </div>
        <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={toTarget} onChange={(e) => setToTarget(e.target.checked)} disabled={running} />Stop when {reg} reaches {TARGET_PER_REGION} companies ({short} short now)</label>
        {paid && <label className="row small" style={{ gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} disabled={running} /><span><b>I allow this to use my Apollo credits.</b> Up to {tasks.filter((t) => t.src === 'apollo').length} company searches (about one credit each) and {tasks.filter((t) => t.src === 'ai').length} assistant questions (credits vary). Nothing is emailed.</span></label>}
        <div className="note info small">{tasks.length} checks, about {minutes} minutes. Keep this window open. {last && <>Last checked {new Date(last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.</>}</div>
        {run && (
          <div className="stack" style={{ gap: 4 }}>
            <div className="bar" role="progressbar" aria-valuenow={run.i} aria-valuemin={0} aria-valuemax={run.total}><i style={{ width: `${(run.i / Math.max(1, run.total)) * 100}%` }} /></div>
            <div className="small">{running ? `Checking ${run.label}… (${run.i} of ${run.total})` : done ? 'Finished.' : 'Stopped.'} <b>{run.added}</b> new {run.added === 1 ? 'company' : 'companies'} added{Object.keys(run.by).length ? ` (${Object.entries(run.by).map(([k, v]) => `${v} from ${SOURCES.find((s) => s.id === k)?.label.toLowerCase()}`).join(', ')})` : ''}; {run.known} were already on your list and {run.dropped} did not pass the checks.</div>
            {run.failed.length > 0 && <div className="note bad small">{run.failed.slice(0, 3).map((f, i) => <div key={i}>{f}</div>)}{run.failed.length > 3 && <div>…and {run.failed.length - 3} more</div>}</div>}
          </div>
        )}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sm" disabled={comp.busy || running} onClick={competitors}>{comp.busy ? 'Checking competitors…' : 'Also check for new competitors'}</button>
          {comp.msg && <span className="small">{comp.msg} {/review/.test(comp.msg) && <a href="/p/vobiz#competitors">Open competitors</a>}</span>}
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          {running ? <button className="btn" onClick={() => (stop.current = true)}>Stop after this check</button> : <button className="btn" onClick={onClose}>{done ? 'Done' : 'Cancel'}</button>}
          {!running && <button className="btn primary" disabled={!tasks.length || (paid && !allow)} onClick={start}>{done ? 'Run again' : 'Start'}</button>}
        </div>
      </div>
    </div>
  );
}
