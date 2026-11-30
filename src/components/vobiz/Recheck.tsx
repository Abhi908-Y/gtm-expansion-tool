'use client';
import { useRef, useState } from 'react';
import type { Crm } from '@/crm/model';
import { REGIONS } from '@/crm/model';
import { recheckPlan } from '@/vobiz/groups';
import { call } from '../shared';
import { crmApi } from './api';

type Progress = { i: number; total: number; label: string; added: number; dropped: number; known: number; apollo: number; failed: string[] };

/** Goes back to the web for new companies in a region, one country and one kind at a time, and adds what it can verify. */
export default function Recheck({ crm, region, apollo, onClose, reload }: { crm: Crm; region: string; apollo: boolean; onClose: () => void; reload: () => Promise<void> }) {
  const [reg, setReg] = useState(region);
  const [scope, setScope] = useState<'both' | 'partner' | 'enterprise'>('both');
  const [depth, setDepth] = useState<'quick' | 'full'>('quick');
  const [useApollo, setUseApollo] = useState(apollo);
  const [run, setRun] = useState<Progress | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [comp, setComp] = useState<{ busy: boolean; msg: string }>({ busy: false, msg: '' });
  const stop = useRef(false);
  const plan = recheckPlan(reg, scope, depth);
  const last = crm.lastCheck?.[reg];

  const start = async () => {
    stop.current = false;
    setRunning(true);
    setDone(false);
    const p: Progress = { i: 0, total: plan.length, label: '', added: 0, dropped: 0, known: 0, apollo: 0, failed: [] };
    setRun({ ...p });
    // three checks at a time; results are added one request at a time so nothing overwrites anything
    let adding: Promise<void> = Promise.resolve();
    const queue = [...plan];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let s = queue.shift(); s && !stop.current; s = queue.shift()) {
          p.label = s.label;
          setRun({ ...p });
          try {
            const r = await crmApi('recheck', { region: reg, country: s.country, group: s.group, apollo: useApollo });
            p.dropped += r.dropped;
            p.known += r.known ?? 0;
            p.apollo += r.apollo ?? 0;
            if (r.found.length) {
              adding = adding.then(async () => {
                const x = await crmApi('foundAdd', { region: reg, found: r.found });
                p.added += x.added;
                setRun({ ...p });
                await reload(); // new rows show up as it goes
              }).catch((e) => void p.failed.push(`Saving: ${(e as Error).message}`));
            }
          } catch (e) {
            p.failed.push(`${s.label}: ${(e as Error).message}`);
          }
          p.i++;
          setRun({ ...p });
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
        <p className="muted small">Goes back to the web, country by country, for companies that are not on your list yet. A company is only added when its own website opens, its name is on it, and a page we fetched backs the claim with a quote. Everything it adds is tagged <b>New</b>.</p>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <label className="small muted">Region<select value={reg} onChange={(e) => setReg(e.target.value)} disabled={running}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="small muted">Look for<select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} disabled={running}><option value="both">Partners and customers</option><option value="partner">Partners only</option><option value="enterprise">Customers only</option></select></label>
          <label className="small muted">How deep<select value={depth} onChange={(e) => setDepth(e.target.value as typeof depth)} disabled={running}><option value="quick">Quick: partners, banks, real estate, automotive</option><option value="full">Full: every sector</option></select></label>
        </div>
        {apollo ? <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={useApollo} onChange={(e) => setUseApollo(e.target.checked)} disabled={running} />Also search Apollo for companies (about one credit per country check)</label> : <div className="note warn small">Apollo is not connected, so this checks the web only. Add APOLLO_API_KEY to also search Apollo and find people.</div>}
        <div className="note info small">{plan.length} checks ({reg}: {plan.length ? `${new Set(plan.map((s) => s.country)).size} countries`: 'nothing selected'}), about {Math.max(1, Math.round(plan.length * 0.6))} minutes. Keep this window open. {last && <>Last checked {new Date(last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.</>}</div>
        {run && (
          <div className="stack" style={{ gap: 4 }}>
            <div className="bar" role="progressbar" aria-valuenow={run.i} aria-valuemin={0} aria-valuemax={run.total}><i style={{ width: `${(run.i / Math.max(1, run.total)) * 100}%` }} /></div>
            <div className="small">{running ? `Checking ${run.label}… (${run.i} of ${run.total})` : done ? 'Finished.' : 'Stopped.'} <b>{run.added}</b> new {run.added === 1 ? 'account' : 'accounts'} added{run.apollo ? ` (${run.apollo} from Apollo)` : ''}; {run.known} were already on your list and {run.dropped} did not pass the checks.</div>
            {run.failed.length > 0 && <div className="note bad small">{run.failed.slice(0, 3).map((f, i) => <div key={i}>{f}</div>)}{run.failed.length > 3 && <div>…and {run.failed.length - 3} more</div>}</div>}
          </div>
        )}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sm" disabled={comp.busy || running} onClick={competitors}>{comp.busy ? 'Checking competitors…' : 'Also check for new competitors'}</button>
          {comp.msg && <span className="small">{comp.msg} {/review/.test(comp.msg) && <a href="/p/vobiz#competitors">Open competitors</a>}</span>}
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          {running ? <button className="btn" onClick={() => (stop.current = true)}>Stop after this check</button> : <button className="btn" onClick={onClose}>{done ? 'Done' : 'Cancel'}</button>}
          {!running && <button className="btn primary" disabled={!plan.length} onClick={start}>{done ? 'Run again' : 'Start the recheck'}</button>}
        </div>
      </div>
    </div>
  );
}
