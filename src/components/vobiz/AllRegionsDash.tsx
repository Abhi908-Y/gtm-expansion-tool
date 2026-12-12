// The summary at the top of every region tab (and All regions): four numbers, the outreach funnel, how people were reached, and replies by region. Vobiz orange is scoped to .dash.
export type DashProps = { companies: number; contacts: number; withEmail: number; level1: number; level2: number; replied: number; linkedin: number; email: number; splitTitle: string; split: [string, number][] };

const ratio = (n: number, of: number) => (of ? (n / of) * 100 : 0);
// one decimal under 10%, so 6 of 1,829 reads 0.3% and not 0%
const pct = (n: number, of: number) => { const p = ratio(n, of); return p >= 10 ? String(Math.round(p)) : p.toFixed(1).replace(/\.0$/, ''); };

export default function AllRegionsDash({ companies, contacts, withEmail, level1, level2, replied, linkedin, email, splitTitle, split }: DashProps) {
  const kpis: [string, number, string, boolean?][] = [
    ['Companies', companies, 'with people to contact', true],
    ['Contacts', contacts, `${withEmail.toLocaleString('en-US')} with an email`],
    ['Level 1 reached', level1, `${linkedin} LinkedIn · ${email} email`],
    ['Replies', replied, `${pct(replied, level1)}% of those reached`],
  ];
  const funnel: [string, number][] = [['Contacts found', contacts], ['Level 1 reached', level1], ['Level 2 follow-up', level2], ['Replied', replied]];
  const channels = linkedin + email;
  return (
    <section className="dash" aria-label="Outreach summary">
      <div className="dash-kpis">
        {kpis.map(([k, v, sub, hot]) => <div key={k} className={`dash-k ${hot ? 'hot' : ''}`}><small>{k}</small><strong>{v.toLocaleString('en-US')}</strong><em>{sub}</em></div>)}
      </div>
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
