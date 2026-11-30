// A recheck of the market: web research for companies we do not have yet, kept only when a page we fetched backs the claim.
// Same rules as the batch script: the website must open (robots respected), the company name must be on it, the quote must appear verbatim on a fetched page, and a second check must agree the quote supports the claim.
import accountsData from '../../data/vobiz/accounts.json';
import curated from '../../data/vobiz/curated-accounts.json';
import toolAccounts from '../../data/vobiz/tool-accounts.json';
import { cleanDomain } from '../compete/compete';
import type { Crm, Found } from '../crm/model';
import { Bad } from '../errors';
import { geminiConfigured, geminiJson, geminiSearchText } from '../research/gemini';
import { fetchPage } from '../scrape/fetchPage';
import { COUNTRIES, GROUPS } from './groups';

type Cand = { company: string; country: string; website: string; sector: string; what: string; signal: string; sourceUrl: string; quote: string };
const SUFFIX = /\b(ltd|limited|inc|llc|gmbh|ag|sa|bv|ab|sas|sl|plc|co|corp|corporation|pte|pty|sdn|bhd|jsc|pt|tbk|fze|fzco|dmcc|as|oy|nv)\b/g;
const key = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(SUFFIX, ' ').replace(/\s+/g, '');
const text = (s: string) => s.toLowerCase().replace(/[‘’‛`´]/g, "'").replace(/[“”]/g, '"').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const httpUrl = (s: string) => {
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
};
const domainOf = (u: string) => cleanDomain(u) ?? u.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];

/** Everything we already have, by company name and by website, so a recheck only reports what is new. */
export function knownSet(crm: Crm) {
  const accounts = [...(accountsData.accounts as { company: string; website?: string }[]), ...(curated.accounts as { company: string; website?: string }[]), ...((toolAccounts.accounts ?? []) as { company: string; website?: string }[]), ...(crm.found ?? []), ...crm.leads.map((l) => ({ company: l.company, website: l.website }))];
  const names = new Set(accounts.flatMap((a) => [key(a.company), ...a.company.split(/[,/]/).map(key)]).filter((n) => n.length >= 4));
  const domains = new Set(accounts.flatMap((a) => (a.website ? [domainOf(a.website)] : [])).filter(Boolean));
  return { names, domains, list: accounts.map((a) => a.company) };
}
export const isKnown = (k: ReturnType<typeof knownSet>, company: string, domain: string | null) => {
  const n = key(company);
  return (domain ? k.domains.has(domain) : false) || [...k.names].some((x) => x === n || (n.length >= 6 && x.length >= 6 && (x.includes(n) || n.includes(x))));
};

async function candidates(region: string, country: string, groupId: string, known: string[]): Promise<{ cands: Cand[]; allowed: string[]; kind: Found['kind'] }> {
  const g = GROUPS.find((x) => x.id === groupId);
  if (!g || !(COUNTRIES[region] ?? []).includes(country)) throw new Bad('Unknown check');
  const task =
    g.kind === 'partner'
      ? `Find at least 10 REAL companies based or operating in ${country} that are ${g.desc}. Include small and mid-size companies, not only global names. Exclude telephony/CPaaS/SIP carriers and SMS aggregators. Allowed sector values: ${g.allowed.join(' | ')}.`
      : `Find up to 8 named ${g.desc} in ${country} (not telephony vendors) with PUBLIC evidence of a calling, contact-centre or WhatsApp-heavy customer operation: for example a careers page hiring contact-centre / telesales / customer-service agents, a published contact-centre or AI-voice deployment, or a customer story from a contact-centre vendor. Allowed sector values: ${g.allowed.join(' | ')}.`;
  const notesPrompt =
    'Use Google Search to research the task below thoroughly. Write plain-prose research notes. For EVERY company give: its exact legal/brand name, country, the full home-page URL of its own website, one specific page URL (its own site, a careers page, a customer story or a news article) that evidences the claim, and one exact sentence copied word for word from that page. Only list companies you actually found in search results; never guess a URL. Do not repeat these companies already on our list: ' +
    known.slice(0, 400).join('; ') +
    '.\n\nTASK:\n' +
    task;
  let r = await geminiSearchText(notesPrompt);
  if (!r.sources.length) r = await geminiSearchText(notesPrompt + '\n\nIMPORTANT: you must run Google Search. Do not answer from memory.');
  if (!r.sources.length) return { cands: [], allowed: g.allowed, kind: g.kind };
  const data = (await geminiJson(
    'Convert the research notes below into JSON: {"candidates":[{"company":"","country":"","website":"","sector":"","what":"one line on what the company does","signal":"one line on why a telephony provider (SIP trunks, voice APIs, phone numbers for AI voice and contact centres) would fit","sourceUrl":"","quote":""}]}. ' +
      `Use ONLY facts in the notes. "sector" must be exactly one of: ${g.allowed.join(' | ')}. "website" is the company's home page URL and "sourceUrl" the page the quote came from; use "" when the notes do not give them (never invent a URL). "quote" must be the sentence copied exactly in the notes, or "". Skip any company without a website URL in the notes.\n\nRESEARCH NOTES:\n` +
      r.text,
  )) as { candidates?: Record<string, unknown>[] };
  const cands = (data.candidates ?? []).slice(0, 14).map((c) => ({ company: str(c.company), country: str(c.country), website: str(c.website), sector: str(c.sector), what: str(c.what), signal: str(c.signal), sourceUrl: str(c.sourceUrl), quote: str(c.quote) }));
  return { cands, allowed: g.allowed, kind: g.kind };
}

async function verify(c: Cand, region: string, kind: Found['kind'], allowed: string[], k: ReturnType<typeof knownSet>, taken: Set<string>): Promise<{ found?: Found; why?: string }> {
  const site = httpUrl(c.website);
  const domain = site ? cleanDomain(site) : null;
  if (!c.company || !site || !domain) return { why: 'no usable website' };
  if (!allowed.includes(c.sector)) return { why: 'wrong sector' };
  if (isKnown(k, c.company, domain) || taken.has(domain)) return { why: 'already known' };
  const home = await fetchPage(site);
  if (!home.ok) return { why: `website not fetchable (${home.code})` };
  const blob = text(`${home.page.title ?? ''} ${home.page.text}`).replace(/ /g, '') + domain.replace(/[^a-z0-9]/g, '');
  const first = text(c.company).split(' ')[0];
  if (!blob.includes(text(c.company.replace(/\(.*?\)/g, ' ').replace(SUFFIX, ' ')).replace(/ /g, '')) && !(first.length >= 4 && blob.includes(first))) return { why: 'company name not on its home page' };
  const srcUrl = httpUrl(c.sourceUrl) ?? site;
  const src = srcUrl === home.page.url || srcUrl === site ? home : await fetchPage(srcUrl);
  if (!src.ok) return { why: 'source page not fetchable' };
  const hay = text(src.page.text) + ' | ' + text(src.page.full);
  const wanted = text(c.quote);
  if (wanted.split(' ').length < 6 || !hay.includes(wanted)) return { why: 'no verbatim quote on the source page' };
  const claim = kind === 'partner' ? 'provides voice AI agents, AI voice platforms, contact-centre software, dialers or call-centre/BPO services, or builds such voice/CX solutions for clients' : 'runs or is hiring for a calling, contact-centre, telesales or WhatsApp-heavy customer operation, or has a published contact-centre / AI-voice deployment';
  try {
    const j = (await geminiJson(
      `Judge strictly using ONLY the quote and URL below, not outside knowledge. Company: ${c.company}. Claimed country: ${c.country}. Quote: "${c.quote}". Page URL: ${src.page.url}. Return {"supports":true|false,"reason":"short"}. supports is true only if the quote shows the company ${claim}, AND nothing in the quote or URL says the company is based in a different country than claimed.`,
    )) as { supports?: unknown };
    if (j.supports !== true) return { why: 'quote does not support the claim' };
  } catch {
    return { why: 'claim check failed' };
  }
  const found: Found = { id: 'f' + key(domain), region, kind, sector: c.sector, company: c.company, country: c.country, website: home.page.url, what: c.what, signal: c.signal, sourceUrl: src.page.url, quote: c.quote.replace(/\s+/g, ' ').slice(0, 400), foundAt: new Date().toISOString(), via: 'web' };
  return { found };
}

/** One country, one kind of company. Returns only the verified, new ones. */
export async function discoverStep(crm: Crm, region: string, country: string, group: string): Promise<{ found: Found[]; checked: number; dropped: number; known: number }> {
  if (geminiConfigured()) throw new Bad('The research step is switched off on this site (no Gemini key).', 503);
  const k = knownSet(crm);
  const { cands, allowed, kind } = await candidates(region, country, group, k.list);
  const taken = new Set<string>();
  const found: Found[] = [];
  let dropped = 0;
  let known = 0;
  // four at a time: polite to the sites, quick enough for one request
  const queue = [...cands];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        try {
          const r = await verify(c, region, kind, allowed, k, taken);
          if (r.found) {
            taken.add(cleanDomain(r.found.website) ?? '');
            found.push(r.found);
          } else if (r.why === 'already known') known++;
        else dropped++;
        } catch {
          dropped++;
        }
      }
    }),
  );
  return { found, checked: cands.length, dropped, known };
}

/** The id a found account gets: the same company found twice, on the web and in Apollo, is one account. */
export const foundId = (domain: string) => 'f' + key(domain);
export const domainFromUrl = domainOf;

export type Lead3 = { company: string; country: string; website: string; about?: string };

/** The page text is searched for one sentence that supports the claim; the code checks it really is on the page. */
async function pageQuote(pageText: string, claim: string): Promise<string> {
  try {
    const out = (await geminiJson(`Below is the text of a web page. If it clearly supports this claim: "${claim}", copy ONE sentence from it exactly, word for word (max 300 characters), as {"quote":"..."}. If it does not support the claim, return {"quote":null}.\n\nPAGE TEXT:\n${pageText.slice(0, 14000)}`)) as { quote?: unknown };
    return str(out.quote);
  } catch {
    return '';
  }
}

/**
 * A company that came from Apollo (a search or its assistant) is kept only on the same terms as one found on the web:
 * its website opens, its name is on it, and a sentence copied from that page shows it is the kind of company we want.
 */
export async function qualify(c: Lead3, region: string, groupId: string, k: ReturnType<typeof knownSet>, taken: Set<string>, via: 'apollo' | 'apollo-ai'): Promise<{ found?: Found; why?: string }> {
  const g = GROUPS.find((x) => x.id === groupId);
  const site = httpUrl(c.website);
  const domain = site ? cleanDomain(site) : null;
  if (!g || !c.company || !site || !domain) return { why: 'no usable website' };
  if (isKnown(k, c.company, domain) || taken.has(domain)) return { why: 'already known' };
  const home = await fetchPage(site);
  if (!home.ok) return { why: `website not fetchable (${home.code})` };
  const blob = text(`${home.page.title ?? ''} ${home.page.text}`).replace(/ /g, '') + domain.replace(/[^a-z0-9]/g, '');
  const first = text(c.company).split(' ')[0];
  if (!blob.includes(text(c.company.replace(/\(.*?\)/g, ' ').replace(SUFFIX, ' ')).replace(/ /g, '')) && !(first.length >= 4 && blob.includes(first))) return { why: 'company name not on its home page' };
  const claim = g.kind === 'partner' ? 'provides voice AI agents, AI voice platforms, contact-centre software, dialers or call-centre/BPO services, or builds such voice/CX solutions for clients' : `is a company in this field: ${g.desc}, serving customers at scale`;
  const quote = await pageQuote(home.page.full || home.page.text, claim);
  const hay = text(home.page.text) + ' | ' + text(home.page.full);
  if (text(quote).split(' ').length < 5 || !hay.includes(text(quote))) return { why: 'the page does not show it fits' };
  taken.add(domain);
  return { found: { id: 'f' + key(domain), region, kind: g.kind, sector: g.allowed[0], company: c.company, country: c.country, website: home.page.url, what: c.about || undefined, sourceUrl: home.page.url, quote: quote.replace(/\s+/g, ' ').slice(0, 400), foundAt: new Date().toISOString(), via } };
}

/** Qualify many candidates, a few at a time. */
export async function qualifyAll(list: Lead3[], region: string, groupId: string, k: ReturnType<typeof knownSet>, via: 'apollo' | 'apollo-ai', max: number): Promise<{ found: Found[]; known: number; dropped: number }> {
  const taken = new Set<string>();
  const found: Found[] = [];
  let known = 0;
  let dropped = 0;
  const queue = list.slice(0, max);
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        try {
          const r = await qualify(c, region, groupId, k, taken, via);
          if (r.found) found.push(r.found);
          else if (r.why === 'already known') known++;
          else dropped++;
        } catch {
          dropped++;
        }
      }
    }),
  );
  return { found, known, dropped };
}
