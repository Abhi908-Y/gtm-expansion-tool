// Apollo.io: find companies and the right people at them. Searching companies costs 1 credit a page and searching people costs none;
// getting a person's email costs credits, so it only happens when the user presses the button for that person.
// Written from Apollo's public API docs; needs APOLLO_API_KEY in the environment (a master key).
import { Bad } from '../errors';

const BASE = 'https://api.apollo.io/api/v1';
export const apolloOn = () => !!process.env.APOLLO_API_KEY;

export const TITLES: Record<'partner' | 'enterprise', string[]> = {
  partner: ['CEO', 'Chief Executive Officer', 'Founder', 'Co-founder', 'CTO', 'Chief Technology Officer', 'COO', 'Chief Operating Officer', 'Managing Director', 'Head of Product', 'VP Product', 'Head of Partnerships', 'Director of Engineering'],
  enterprise: ['Chief Operating Officer', 'Head of Operations', 'VP Operations', 'Head of Customer Experience', 'Head of Customer Service', 'Head of Collections', 'Head of Digital', 'CTO', 'Chief Technology Officer', 'Chief Digital Officer', 'Head of Product', 'CEO', 'Founder'],
};

/** Picks n people with different jobs first (leader, technology, product, operations), so four contacts are not four founders. */
export function pickPeople<T extends { title: string; hasEmail: boolean }>(people: T[], n: number): T[] {
  const job = (t: string) => (/found|\bceo\b|chief exec|managing director|owner|president/i.test(t) ? 0 : /\bcto\b|tech|engineer|\bai\b|data|digital/i.test(t) ? 1 : /product/i.test(t) ? 2 : 3);
  const sorted = [...people].sort((a, b) => Number(b.hasEmail) - Number(a.hasEmail));
  const out: T[] = [];
  for (const j of [0, 1, 2, 3]) {
    const p = sorted.find((x) => job(x.title) === j && !out.includes(x));
    if (p) out.push(p);
  }
  for (const p of sorted) if (out.length < n && !out.includes(p)) out.push(p);
  return out.slice(0, n);
}

async function post(path: string, params: Record<string, string | number | string[]>): Promise<any> {
  if (!apolloOn()) throw new Bad('Apollo is not connected on this site yet. Add APOLLO_API_KEY.', 503);
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) q.append(Array.isArray(v) ? `${k}[]` : k, String(x));
  const res = await fetch(`${BASE}/${path}?${q}`, { method: 'POST', headers: { 'x-api-key': process.env.APOLLO_API_KEY!, 'content-type': 'application/json', accept: 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000) });
  if (res.status === 401 || res.status === 403) throw new Bad('Apollo did not accept the key. Check that APOLLO_API_KEY is a master key.', 502);
  if (res.status === 429) throw new Bad('Apollo says too many requests. Wait a minute and try again.', 429);
  const d = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Bad(`Apollo returned an error (${res.status}).`, 502);
  return d;
}

export type ApolloOrg = { name: string; website: string; country: string; industry: string; about: string };
/** Companies in a country matching keywords. One credit a page of up to 100. */
export async function searchCompanies(country: string, keywords: string[], o: { perPage?: number; employees?: string } = {}): Promise<ApolloOrg[]> {
  const d = await post('mixed_companies/search', { organization_locations: [country], q_organization_keyword_tags: keywords, ...(o.employees ? { organization_num_employees_ranges: [o.employees] } : {}), per_page: o.perPage ?? 25, page: 1 });
  return ((d.organizations ?? d.accounts ?? []) as any[])
    .filter((o) => o?.name && (o.website_url || o.primary_domain))
    .map((o) => ({ name: String(o.name), website: String(o.website_url || `https://${o.primary_domain}`), country: String(o.country ?? country), industry: String(o.industry ?? ''), about: String(o.short_description ?? '').slice(0, 240) }));
}

export type ApolloPerson = { id: string; firstName: string; title: string; hasEmail: boolean };
/** People at a company with the titles we sell to. Free: it returns names and titles, not emails. */
export async function searchPeople(domain: string, kind: 'partner' | 'enterprise'): Promise<ApolloPerson[]> {
  const d = await post('mixed_people/api_search', { q_organization_domains_list: [domain], person_titles: TITLES[kind], per_page: 12, page: 1 });
  return ((d.people ?? []) as any[]).filter((p) => p?.id && p.first_name).map((p) => ({ id: String(p.id), firstName: String(p.first_name), title: String(p.title ?? ''), hasEmail: p.has_email !== false }));
}

export type Revealed = { name: string; title: string; email: string; emailStatus: string; linkedin: string; company: string; country: string };
/** Full details for one person, including the email. Uses Apollo credits. */
export async function reveal(id: string): Promise<Revealed> {
  const d = await post('people/match', { id });
  const p = d.person;
  if (!p?.first_name) throw new Bad('Apollo found no details for that person.', 404);
  return { name: [p.first_name, p.last_name].filter(Boolean).join(' '), title: String(p.title ?? ''), email: String(p.email ?? ''), emailStatus: p.email_status === 'verified' ? 'Verified' : p.email ? 'Unverified' : 'Unavailable', linkedin: String(p.linkedin_url ?? ''), company: String(p.organization?.name ?? ''), country: String(p.country ?? p.organization?.country ?? '') };
}

/** A company's website, from its name (one credit). Only accepted when Apollo's company name matches the one asked for. */
export async function findDomain(name: string): Promise<string> {
  const d = await post('mixed_companies/search', { q_organization_name: name, per_page: 3, page: 1 });
  const norm = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '');
  const want = norm(name);
  const hit = ((d.organizations ?? d.accounts ?? []) as any[]).find((o) => o?.name && (o.primary_domain || o.website_url) && (norm(o.name) === want || (want.length >= 5 && (norm(o.name).startsWith(want) || want.startsWith(norm(o.name))))));
  return hit ? String(hit.primary_domain || String(hit.website_url).replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) : '';
}

async function postJson(path: string, body: object): Promise<any> {
  if (!apolloOn()) throw new Bad('Apollo is not connected on this site yet. Add APOLLO_API_KEY.', 503);
  const res = await fetch(`${BASE}/${path}`, { method: 'POST', headers: { 'x-api-key': process.env.APOLLO_API_KEY!, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (res.status === 401 || res.status === 403) throw new Bad('Apollo did not accept the key. Check that APOLLO_API_KEY is a master key.', 502);
  if (res.status === 429) throw new Bad('Apollo says too many requests. Wait a minute and try again.', 429);
  const d = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Bad(`Apollo returned an error (${res.status}).`, 502);
  return d;
}

/**
 * Asks Apollo's own AI assistant a question and waits for its written answer.
 * The assistant acts with the account's permissions and a key cannot be limited to searching, so the instruction says search only.
 */
export async function askAssistant(question: string, maxMs = 220000): Promise<string> {
  const started = Date.now();
  const instruction = `Search only. Do not enrich, enroll, email, save, add, label or change any data, and do not use credits for anything but searching. ${question}`;
  let d = await postJson('agents/task', { instruction });
  const id = d.task_id as string;
  const said: string[] = [];
  let cursor: unknown = undefined;
  for (;;) {
    for (const m of (d.messages ?? []) as { role?: string; content?: unknown }[]) if (m.role === 'assistant' && typeof m.content === 'string') said.push(m.content);
    if (d.cursor !== undefined) cursor = d.cursor;
    if (d.next_action && d.next_action !== 'poll_again') break;
    if (Date.now() - started > maxMs) throw new Bad('Apollo\u2019s assistant took too long. Try again.', 504);
    await new Promise((ok) => setTimeout(ok, Math.min(Number(d.poll_after_ms) || 8000, 8000)));
    d = await postJson('agents/poll_task', { task_id: id, ...(cursor !== undefined ? { cursor } : {}) });
  }
  // the progress lines are short; the findings are the long messages
  return said.filter((t) => t.length > 150).join('\n\n');
}
