'use client';
// A proposed shortlist of partners for each region: the partner companies ranked by how strong the fit signal is, then by whether we have a contact.
import { useMemo, useState } from 'react';
import { REGIONS, connectedLevel, normName } from '@/crm/model';
import { type Row, buildRows, sameCompany } from './rows';
import { useCrm } from './useCrm';

const SIZE = 50; // the brief asks for 30–50 per region
const RANK = { high: 3, medium: 2, low: 1, gap: 0 } as const;

export default function PartnerShortlist() {
  const { crm, all, err } = useCrm();
  const [region, setRegion] = useState<string>(REGIONS[0]);

  const lists = useMemo(() => {
    if (!crm) return null;
    return Object.fromEntries(REGIONS.map((reg) => {
      const byCompany = new Map<string, Row[]>();
      for (const r of buildRows(all, crm, reg)) if (r.kind === 'partner') byCompany.set(normName(r.company), [...(byCompany.get(normName(r.company)) ?? []), r]);
      const list = [...byCompany.values()].map((rows) => {
        const contact = rows.filter((r) => r.lead).sort((a, b) => Number(!!b.lead!.email) - Number(!!a.lead!.email) || connectedLevel(b.lead!, crm.sequences) - connectedLevel(a.lead!, crm.sequences))[0];
        const strength = all.find((a) => sameCompany(a.company, rows[0].company))?.strength ?? 'medium';
        return { row: rows[0], contact, rank: RANK[strength] };
      });
      list.sort((a, b) => b.rank - a.rank || Number(!!b.contact?.lead?.email) - Number(!!a.contact?.lead?.email) || a.row.company.localeCompare(b.row.company));
      return [reg, list] as const;
    }));
  }, [crm, all]);

  if (err) return <div className="hb-content"><div className="hb-note">Could not load the partners: {err}</div></div>;
  if (!lists) return <div className="hb-content"><p className="hb-muted">Loading the partners…</p></div>;
  const list = lists[region];
  const shown = list.slice(0, SIZE);
  const status = (c?: Row) => (!c?.lead ? 'No contact yet' : c.lead.bounced ? 'Bounced' : c.lead.reply ? 'Replied' : connectedLevel(c.lead, crm!.sequences) ? `Level ${connectedLevel(c.lead, crm!.sequences)}` : 'Not contacted');

  return (
    <div className="hb-content hb-view">
      <h2>Partner shortlist</h2>
      <p className="hb-lead">The brief asks for 30 to 50 partners shortlisted in each region. This is a proposed shortlist for Vobiz to confirm: the partner companies we found, ranked by how strong the fit signal is, then by whether we have a contact.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0 4px' }}>
        {REGIONS.map((r) => <button key={r} className={`btn sm ${r === region ? '' : 'ghost'}`} aria-pressed={r === region} onClick={() => setRegion(r)}>{r} · {lists[r].length}</button>)}
      </div>
      <p className="hb-small hb-muted">{region}: {list.length} partner companies found; the top {shown.length} are shown.</p>
      <div className="hb-table-wrap">
        <table>
          <thead><tr><th>#</th><th>Company</th><th>Type</th><th>Fit signal</th><th>Contact</th><th>Status</th></tr></thead>
          <tbody>
            {shown.map(({ row, contact }, i) => (
              <tr key={row.key}>
                <td>{i + 1}</td>
                <td><b>{row.company}</b><div className="hb-small hb-muted">{row.country || '–'}</div></td>
                <td>{row.sector || '–'}</td>
                <td>{row.strengthLabel || '–'}</td>
                <td>{contact?.lead ? <>{contact.lead.name}<div className="hb-small hb-muted">{contact.lead.title}</div></> : <span className="hb-muted">–</span>}</td>
                <td><span className={`pill ${contact?.lead?.reply ? 'good' : ''}`}>{status(contact)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="hb-note">What partners get (a referral fee, a technical integration or joint selling) is still to be agreed with Vobiz, and Vobiz is not yet confirmed to have a referral programme. The shortlist is a starting point, not an agreed list.</div>
    </div>
  );
}
