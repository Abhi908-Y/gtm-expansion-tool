import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildRows, tabOf } from '@/components/vobiz/rows';
import { sharedCrm } from '@/crm/actions';
import { REGIONS, STAGE_TABS, connectedLevel, levelDate, reachedOn } from '@/crm/model';
import { allAccounts } from '@/vobiz/accounts';
import sections from '../../../../../data/vobiz/sections.json';
import Live from '@/components/vobiz/Live';
import '@/components/vobiz/hub.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Vobiz AI International Expansion Strategy: progress', robots: { index: false, follow: false } };

const label = Object.fromEntries(STAGE_TABS.map((t) => [t.id, t.label]));
const fmt = (iso: string) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

/** A read-only progress page for someone you share the link with. It shows companies and where each stands, each contact with their job title, email and LinkedIn; never phone numbers. */
export default async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const crm = await sharedCrm((await params).token);
  if (!crm) notFound();
  const accounts = [...allAccounts, ...(crm.found ?? []).map((f) => ({ region: f.region, kind: f.kind, sector: f.sector, company: f.company, country: f.country, profile: f.what, website: f.website, signal: f.signal ?? '', strength: 'medium' as const, strengthLabel: 'Found by recheck', source: 'found-web', sourceUrl: f.sourceUrl, quote: f.quote }))];
  const html = (sections.html as Record<string, string>).playbook;
  const updated = [...crm.leads.flatMap((l) => l.log.map((e) => e.at)), ...(Object.values(crm.lastCheck ?? {}))].sort().at(-1);

  return (
    <main className="landing" style={{ maxWidth: 1180, margin: '0 auto', padding: '24px max(16px, 3vw) 60px' }}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="pill good">Shared view · read only{updated ? ` · updated ${new Date(updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</span>
        <Live />
        <span className="muted small">Updates by itself as the work happens. Phone numbers are not shown.</span>
      </div>
      <h1 style={{ margin: '12px 0 4px', fontSize: 30 }}>Vobiz AI International Expansion Strategy</h1>
      <p className="muted" style={{ marginBottom: 18 }}>Where outreach stands in each region, and the 90-day plan it follows.</p>

      <section className="card" style={{ marginBottom: 18 }}>
        <h2 style={{ marginBottom: 10 }}>Outreach by region</h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ minWidth: 720 }}>
            <thead><tr><th>Region</th><th className="num">Companies</th><th className="num">On LinkedIn</th><th className="num">Emailed</th><th className="num">Level 1</th><th className="num">Level 2</th><th className="num">Level 3</th><th className="num">Replied</th><th className="num">Meetings</th></tr></thead>
            <tbody>
              {REGIONS.map((r) => {
                const rows = buildRows(accounts, crm, r);
                const ppl = rows.flatMap((x) => (x.lead ? [x.lead] : []));
                const reached = (n: number) => ppl.filter((l) => connectedLevel(l, crm.sequences) >= n).length;
                return (
                  <tr key={r}>
                    <td><b>{r}</b></td><td className="num">{new Set(rows.map((x) => x.company)).size}</td><td className="num">{ppl.filter((l) => reachedOn(l, crm.sequences, 'linkedin')).length}</td><td className="num">{ppl.filter((l) => reachedOn(l, crm.sequences, 'email')).length}</td><td className="num">{reached(1)}</td><td className="num">{reached(2)}</td><td className="num">{reached(3)}</td>
                    <td className="num">{ppl.filter((l) => l.reply || ['replied', 'meeting', 'pilot', 'won'].includes(l.stage)).length}</td><td className="num">{ppl.filter((l) => ['meeting', 'pilot', 'won'].includes(l.stage)).length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {REGIONS.map((r) => {
        const rows = buildRows(accounts, crm, r);
        return (
          <section className="card" key={r} style={{ marginBottom: 18 }}>
            <h2 style={{ marginBottom: 2 }}>{r}</h2>
            <p className="muted small" style={{ marginBottom: 10 }}>{rows.length} target accounts: partners who resell or build on Vobiz, and customers who call at scale.</p>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ minWidth: 980 }}>
                <thead><tr><th>Company</th><th>Contact</th><th>Type</th><th>Sector</th><th>Stage</th><th>Reached by</th><th>Level 1</th><th>Level 2</th><th>Level 3</th><th>Reply</th></tr></thead>
                <tbody>
                  {[...rows].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'partner' ? -1 : 1) || a.company.localeCompare(b.company)).map((x) => {
                    const l = x.lead;
                    const d = (n: 1 | 2 | 3) => (l ? levelDate(l, crm.sequences, n) : '');
                    return (
                      <tr key={x.key}>
                        <td><b>{x.company}</b><div className="muted small">{x.country}</div></td>
                        <td>{l ? <><b>{l.name}</b><div className="muted small">{l.title}</div>{l.email && <div className="muted small">{l.email}</div>}{l.linkedin?.startsWith('https://') && <div className="small"><a href={l.linkedin} target="_blank" rel="noreferrer noopener">LinkedIn</a></div>}</> : <span className="muted">–</span>}</td>
                        <td>{x.kind === 'partner' ? 'Partner' : 'Customer'}</td>
                        <td>{x.sector}</td>
                        <td>{label[tabOf(x, crm)]}</td><td>{l ? [reachedOn(l, crm.sequences, 'linkedin') && 'LinkedIn', reachedOn(l, crm.sequences, 'email') && 'Email'].filter(Boolean).join(' + ') || '–' : '–'}</td>
                        <td>{fmt(d(1)) || '–'}</td><td>{fmt(d(2)) || '–'}</td><td>{fmt(d(3)) || '–'}</td>
                        <td>{l?.reply || ['replied', 'meeting'].includes(l?.stage ?? '') ? 'Replied' : l && connectedLevel(l, crm.sequences) ? 'No reply yet' : '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <section className="card">
        <h2 style={{ marginBottom: 10 }}>90-day playbook</h2>
        <div className="hb-content" dangerouslySetInnerHTML={{ __html: html }} />
      </section>
    </main>
  );
}
