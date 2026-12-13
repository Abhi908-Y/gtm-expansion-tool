// The outreach table's rows: every target company, with the person we reach at it (if any). Shared by the screen and the Excel file so they always agree.
import { type Crm, type Found, type Kind, type Lead, normName, stageTab } from '@/crm/model';

export type Account = { region: string; kind: Kind; sector: string; industry?: string; company: string; country: string; profile?: string; website?: string; signal: string; strength: 'high' | 'medium' | 'low' | 'gap'; strengthLabel: string; source: string; competitor?: string; tier?: string; sourceUrl?: string; quote?: string; isNew?: boolean; foundId?: string };
export type Row = { key: string; region: string; kind: Kind; sector: string; company: string; country: string; website?: string; signals: { text: string; href?: string }[]; strengthLabel?: string; source: string; isNew: boolean; foundId?: string; lead?: Lead };

/** The research list plus the accounts the recheck found, tagged New until seen. */
export const withFound = (accounts: Account[], found: Found[] = []): Account[] => [...accounts, ...found.map((f) => ({ region: f.region, kind: f.kind, sector: f.sector, industry: f.sector, company: f.company, country: f.country, profile: f.what, website: f.website, signal: f.signal ?? '', strength: 'medium' as const, strengthLabel: f.via === 'apollo' ? 'Found in Apollo' : 'Found by recheck', source: f.via === 'apollo' ? 'found-apollo' : 'found-web', sourceUrl: f.sourceUrl, quote: f.quote, isNew: !f.seen, foundId: f.id }))];

/** People at a company: names match exactly or one starts with the other ("Kata.ai" and "Kata.ai Pte"). */
export const sameCompany = (a: string, b: string) => {
  const x = normName(a);
  const y = normName(b);
  return !!x && !!y && (x === y || x.startsWith(y + ' ') || y.startsWith(x + ' '));
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
function signalsOf(a: Account) {
  const s: Row['signals'] = [];
  if (a.profile) s.push({ text: clip(a.profile, 110) });
  if (a.source === 'competitor-client' && a.competitor) s.push({ text: `Client of ${a.competitor}` });
  // for accounts the tool found, this line is its own reading of why they fit; the quote below it is the evidence
  if (a.signal && !/^Why it may fit \(/.test(a.signal)) s.push({ text: clip(a.source.startsWith('found-') ? `Our reading: ${a.signal}` : a.signal, 130) });
  if (a.source === 'tool' && a.quote) s.push({ text: `“${clip(a.quote, 90)}”`, href: a.sourceUrl });
  if (a.source === 'found-web' && a.quote) s.push({ text: `“${clip(a.quote, 90)}”`, href: a.sourceUrl });
  return s.slice(0, 3);
}

/** What goes into the "signal" of a lead made from an account: the single most useful line. */
export const signalLine = (a: Account) => signalsOf(a).find((x) => !x.text.startsWith('“') && !x.text.startsWith('Client of'))?.text ?? signalsOf(a)[0]?.text ?? '';

const REGION_FIRST = 'Southeast Asia'; // where a region-less person at a global platform is shown (the same default as `here` below)

export function buildRows(accounts: Account[], crm: Crm, region?: string): Row[] {
  const rows: Row[] = [];
  const used = new Set<string>();
  for (const a of accounts) {
    if (region && a.region !== region && a.region !== 'All regions') continue;
    const here = region ?? (a.region === 'All regions' ? 'Southeast Asia' : a.region);
    // an "All regions" platform (Vapi, Retell…) is listed in every region, but each person belongs to one region, so counts do not repeat per region
    const global = a.region === 'All regions';
    // !used: a company found twice ("Parloa" and "Parloa GmbH") shows its people once, under the first entry
    const leads = crm.leads.filter((l) => !used.has(l.id) && sameCompany(l.company, a.company) && (!region || l.region === region || (!global && l.region === 'Other') || (global && l.region === 'Other' && region === REGION_FIRST)));
    const base = { region: here, kind: a.kind, sector: a.sector, company: a.company, country: a.country, website: a.website, signals: signalsOf(a), strengthLabel: a.strengthLabel, source: a.source, isNew: !!a.isNew, foundId: a.foundId };
    if (leads.length) for (const l of leads) (rows.push({ ...base, key: `${a.region}|${a.company}|${l.id}`, lead: l }), used.add(l.id));
    else rows.push({ ...base, key: `${a.region}|${a.company}` });
  }
  // people imported from Apollo whose company is not on the research list
  for (const l of crm.leads) {
    if (used.has(l.id) || (region && l.region !== region)) continue;
    rows.push({ key: `lead|${l.id}`, region: l.region, kind: l.kind, sector: l.sector, company: l.company, country: l.country, website: l.website, signals: l.signal ? [{ text: clip(l.signal, 120) }] : [], source: 'import', isNew: false, lead: l });
  }
  return rows;
}

export const tabOf = (r: Row, crm: Crm) => stageTab(r.lead, crm.sequences);
