'use client';
// The brief's expected outputs and five questions, each next to where the tool stands today. The numbers are the live CRM's.
import { REGIONS, connectedLevel, normName, reachedOn } from '@/crm/model';
import { buildRows } from './rows';
import { useCrm } from './useCrm';

const STATUS = { done: ['hb-done', 'Done'], doing: ['hb-doing', 'In progress'], todo: ['hb-todo', 'Not yet'] } as const;
const Status = ({ s, text }: { s: keyof typeof STATUS; text?: string }) => <span className={`hb-status ${STATUS[s][0]}`}>{text ?? STATUS[s][1]}</span>;
const Go = ({ to, children }: { to: string; children: React.ReactNode }) => <a href={`#${to}`}>{children}</a>;
const n = (x: number) => x.toLocaleString('en-GB');

export default function Scorecard() {
  const { crm, all, err } = useCrm();
  if (err) return <div className="hb-content"><div className="hb-note">Could not load the live numbers: {err}</div></div>;
  if (!crm) return <div className="hb-content"><p className="hb-muted">Loading the live numbers…</p></div>;

  const stats = (region?: string) => {
    const rows = buildRows(all, crm, region);
    const people = rows.filter((r) => r.lead);
    const lead = (r: (typeof people)[number]) => r.lead!;
    return {
      companies: new Set(rows.map((r) => normName(r.company))).size,
      partners: new Set(rows.filter((r) => r.kind === 'partner').map((r) => normName(r.company))).size,
      contacts: people.length,
      withEmail: people.filter((r) => lead(r).email).length,
      l1: people.filter((r) => connectedLevel(lead(r), crm.sequences) >= 1).length,
      l2: people.filter((r) => connectedLevel(lead(r), crm.sequences) >= 2).length,
      li: people.filter((r) => reachedOn(lead(r), crm.sequences, 'linkedin')).length,
      em: people.filter((r) => reachedOn(lead(r), crm.sequences, 'email')).length,
      replied: people.filter((r) => lead(r).reply || ['replied', 'meeting', 'pilot', 'won'].includes(lead(r).stage)).length,
      meetings: people.filter((r) => ['meeting', 'pilot', 'won'].includes(lead(r).stage)).length,
    };
  };
  const by = Object.fromEntries(REGIONS.map((r) => [r, stats(r)]));
  const tot = stats();
  const perRegion = (f: (s: ReturnType<typeof stats>) => number) => REGIONS.map((r) => `${r.replace('Southeast Asia', 'SE Asia')} ${n(f(by[r]))}`).join(' · ');
  const accountsOk = REGIONS.every((r) => by[r].companies >= 150);

  return (
    <div className="hb-content">
      <p className="hb-lead">The brief asks for a market ranking, a qualified pipeline, a pricing benchmark and a plan for each region, judged on real progress and not on the number of names. This is each of them, with today&rsquo;s numbers from the live CRM.</p>

      <h2>Expected outputs</h2>
      <div className="hb-table-wrap">
        <table>
          <thead><tr><th>Brief asks for</th><th>Target</th><th>Where we are</th><th>Status</th><th /></tr></thead>
          <tbody>
            <tr><td><b>Target accounts</b></td><td>150–200 per region</td><td>{perRegion((s) => s.companies)}</td><td><Status s={accountsOk ? 'done' : 'doing'} text={accountsOk ? 'Above target' : 'Short in a region'} /></td><td><Go to="customers">Open CRM</Go></td></tr>
            <tr><td><b>Partners</b></td><td>30–50 shortlisted per region</td><td>{n(tot.partners)} partner companies found ({perRegion((s) => s.partners)}); top 50 per region proposed</td><td><Status s="doing" text="Proposed" /></td><td><Go to="partners">Open shortlist</Go></td></tr>
            <tr><td><b>Decision-makers</b></td><td>Contacts at each account</td><td>{n(tot.contacts)} contacts, {n(tot.withEmail)} with an email</td><td><Status s="done" /></td><td><Go to="customers">Open CRM</Go></td></tr>
            <tr><td><b>Market ranking</b></td><td>Countries and segments, three regions</td><td>Regions and countries ranked, with the gates and scores shown. Segments are not ranked yet</td><td><Status s="doing" /></td><td><Go to="target-markets">Open ranking</Go></td></tr>
            <tr><td><b>Competitor positioning</b></td><td>Global and regional players</td><td>Who competes where, by region, from desk research</td><td><Status s="doing" /></td><td><Go to="competitors">Open competitors</Go></td></tr>
            <tr><td><b>Pricing benchmark</b></td><td>Against global and regional players</td><td>Vobiz against Twilio, Plivo, Telnyx and Infobip in 17 countries, plus local players by region</td><td><Status s="done" /></td><td><Go to="competitors">Open benchmark</Go></td></tr>
            <tr><td><b>Playbook</b></td><td>60–90 days, for each region</td><td>One 90-day plan and a playbook for each of the three regions</td><td><Status s="done" text="Drafted" /></td><td><Go to="playbook">Open playbook</Go></td></tr>
            <tr><td><b>Outreach</b></td><td>Tailored, approved conversations</td><td>{n(tot.l1)} people reached at Level 1 ({n(tot.li)} on LinkedIn, {n(tot.em)} by email); {n(tot.l2)} at Level 2</td><td><Status s="doing" /></td><td><Go to="customers">Open CRM</Go></td></tr>
            <tr><td><b>Qualified conversations</b></td><td>Replies that are real</td><td>{n(tot.replied + (crm.linkedinReplies ?? 0))} replies: {n(tot.replied)} by email ({perRegion((s) => s.replied)}) and {n(crm.linkedinReplies ?? 0)} on LinkedIn, counted by hand</td><td><Status s="doing" /></td><td><Go to="customers">Open CRM</Go></td></tr>
            <tr><td><b>Meetings set up</b></td><td>Introductory meetings</td><td>{n(tot.meetings)} so far</td><td><Status s={tot.meetings ? 'doing' : 'todo'} /></td><td><Go to="customers">Open CRM</Go></td></tr>
          </tbody>
        </table>
      </div>

      <h2>The five questions</h2>
      <div className="hb-table-wrap">
        <table>
          <thead><tr><th>Question</th><th>Our answer so far</th><th /></tr></thead>
          <tbody>
            <tr><td><b>Where to enter first</b></td><td>Southeast Asia, then the Middle East, then Europe, with Singapore, the UAE and Germany the top-scoring countries.</td><td><Go to="target-markets">Open</Go></td></tr>
            <tr><td><b>Who to sell to</b></td><td>{n(tot.companies)} companies and {n(tot.contacts)} contacts, split between partners and customers.</td><td><Go to="customers">Open</Go></td></tr>
            <tr><td><b>Who can sell with Vobiz</b></td><td>{n(tot.partners)} partner companies found, with a top-50 shortlist for each region for Vobiz to confirm. The terms for partners are still to be agreed.</td><td><Go to="partners">Open</Go></td></tr>
            <tr><td><b>How to acquire customers</b></td><td>Outbound on LinkedIn and email is running. Developer communities, events and ecosystem channels are listed but not yet tested.</td><td><Go to="channels">Open</Go></td></tr>
            <tr><td><b>How to turn it into revenue</b></td><td>A 90-day plan from meetings to pilots, proposals and customers. A revenue figure needs Vobiz&rsquo;s minutes per customer.</td><td><Go to="playbook">Open</Go></td></tr>
          </tbody>
        </table>
      </div>
      <p className="hb-small hb-muted">Numbers are read from the Outreach CRM when this page opens. The counts are people and companies, not emails.</p>
    </div>
  );
}
