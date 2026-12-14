// The summary at the top of every region tab (and All regions): four numbers, the outreach funnel, how people were reached, and replies by region. Vobiz orange is scoped to .dash.
'use client';
import { useState } from 'react';

export type DashProps = { liReplies?: number; onLiReplies?: (n: number) => void | Promise<void>; companies: number; contacts: number; withEmail: number; level1: number; level2: number; replied: number; linkedin: number; email: number; splitTitle: string; split: [string, number][] };

const ratio = (n: number, of: number) => (of ? (n / of) * 100 : 0);
// one decimal under 10%, so 6 of 1,829 reads 0.3% and not 0%
const pct = (n: number, of: number) => { const p = ratio(n, of); return p >= 10 ? String(Math.round(p)) : p.toFixed(1).replace(/\.0$/, ''); };

export default function AllRegionsDash({ liReplies, onLiReplies, companies, contacts, withEmail, level1, level2, replied, linkedin, email, splitTitle, split }: DashProps) {
  const [draft, setDraft] = useState('');
  const total = replied + (liReplies ?? 0); // LinkedIn replies are counted by hand, so they only appear on All regions
  const kpis: [string, number, string, boolean?][] = [
    ['Companies', companies, 'with people to contact', true],
    ['Contacts', contacts, `${withEmail.toLocaleString('en-US')} with an email`],
    ['Level 1 reached', level1, `${linkedin} LinkedIn · ${email} email`],
    ['Replies', total, liReplies === undefined ? `${pct(replied, level1)}% of those reached · email only` : `${pct(total, level1)}% of those reached · ${replied} email · ${liReplies} LinkedIn`],
  ];
  const funnel: [string, number][] = [['Contacts found', contacts], ['Level 1 reached', level1], ['Level 2 follow-up', level2], ['Replied', total]];
  const channels = linkedin + email;
  return (
    <section className="dash" aria-label="Outreach summary">
      <div className="dash-kpis">
        {kpis.map(([k, v, sub, hot]) => <div key={k} className={`dash-k ${hot ? 'hot' : ''}`}><small>{k}</small><strong>{v.toLocaleString('en-US')}</strong><em>{sub}</em></div>)}
      </div>
      {onLiReplies && liReplies !== undefined && (
        <form style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, margin: '8px 2px 0' }} onSubmit={(e) => { e.preventDefault(); const n = Number(draft); if (draft !== '' && Number.isInteger(n) && n >= 0) { void onLiReplies(n); setDraft(''); } }}>
          <label htmlFor="li-replies">LinkedIn replies (counted by hand)</label>
          <input id="li-replies" type="number" min={0} step={1} value={draft} placeholder={String(liReplies)} onChange={(e) => setDraft(e.target.value)} style={{ width: 70 }} />
          <button className="btn sm" type="submit" disabled={draft === ''}>Save</button>
        </form>
      )}
      <div className="dash-row">
        <div className="dash-card">
          <h3>Outreach funnel</h3>
          {funnel.map(([k, v], i) => (
            <div className="dash-f" key={k}>
              <div><span>{k}</span><b>{v.toLocaleString('en-US')}{i > 0 && ` · ${pct(v, contacts)}%`}</b></div>
              <div className="bar"><i className={`s${i}`} style={{ width: `${Math.max(1.5, ratio(v, contacts))}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="dash-card">
          <h3>How we reached people</h3>
          <div className="dash-split" role="img" aria-label={`${linkedin} on LinkedIn, ${email} by email`}><i style={{ width: `${ratio(linkedin, channels)}%` }} /><i className="alt" style={{ width: `${channels ? 100 - ratio(linkedin, channels) : 0}%` }} /></div>
          <p className="dash-lg"><span>LinkedIn {linkedin}</span><span>Email {email}</span></p>
          <h3 style={{ marginTop: 14 }}>{splitTitle}</h3>
          {split.map(([r, n]) => <p className="dash-rg" key={r}><span>{r}</span><b>{n}</b></p>)}
        </div>
      </div>
    </section>
  );
}
