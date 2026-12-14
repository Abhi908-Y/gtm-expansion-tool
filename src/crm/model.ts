// The outreach CRM: people at target accounts, a multi-step sequence, and what has been done to each person.
// Pure code (no Node or browser APIs) so the browser and the server share it.

export const REGIONS = ['Southeast Asia', 'Middle East', 'Europe'] as const;
export type Kind = 'partner' | 'enterprise';
export const KIND_LABEL: Record<Kind, string> = { partner: 'Voice AI companies and channel partners', enterprise: 'Industries and enterprises' };

export const STAGES = [
  { id: 'new', label: 'Not contacted' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'replied', label: 'Replied' },
  { id: 'meeting', label: 'Meeting set' },
  { id: 'pilot', label: 'Pilot' },
  { id: 'won', label: 'Customer' },
  { id: 'lost', label: 'Not interested' },
  { id: 'dnc', label: 'Do not contact' },
] as const;
export type Stage = (typeof STAGES)[number]['id'];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)?.label ?? s;
/** A sequence only keeps running for people who have not answered or been closed. */
export const RUNNING: Stage[] = ['new', 'contacted'];

export type Done = { at: string; how: 'sent' | 'draft' | 'manual'; ref?: string; thread?: string };
export type LogEntry = { at: string; channel: 'email' | 'linkedin' | 'whatsapp' | 'note' | 'status'; text: string };
export type Lead = {
  id: string;
  kind: Kind;
  region: string;
  country: string;
  sector: string;
  company: string;
  website?: string;
  name: string;
  firstName: string;
  title?: string;
  email?: string;
  emailStatus?: string;
  linkedin?: string;
  phone?: string;
  tier?: string;
  stage: Stage;
  startedAt?: string; // YYYY-MM-DD, day 1 of the sequence
  done: Record<string, Done>;
  notes?: string;
  followUp?: string;
  signal?: string; // why this company fits, from the research (used for the opening line)
  reply?: { at: string; snippet: string }; // read from the Gmail thread
  bounced?: boolean;
  drafts?: Record<string, { subject: string; body: string }>; // the user's edits to a step's email for this person
  log: LogEntry[];
  addedAt: string;
};

export type Step = { id: string; day: number; channel: 'linkedin' | 'email'; title: string; subject?: string; body: string; level?: 1 | 2 | 3 };
export type Settings = { senderName: string; cc: string; from?: string; signature: string; whatsapp: string; approved?: boolean };
/** An account the recheck found on the web or in Apollo. It shows in the table with a "New" tag until you dismiss it. */
export type Found = { id: string; region: string; kind: Kind; sector: string; company: string; country: string; website: string; what?: string; signal?: string; sourceUrl?: string; quote?: string; foundAt: string; via: 'web' | 'apollo' | 'apollo-ai'; seen?: boolean };
/** A draft the user rejected, with the reasons. Kept so drafts can be improved from them. */
export const REJECT_REASONS = ['Weak or generic opening', 'Too long', 'Too salesy', 'Wrong person or role', 'Claims Vobiz has not approved', 'Wrong offer or ask', 'Wrong tone', 'Other'] as const;
export type Rejection = { id: string; leadId: string; company: string; person: string; kind: Kind; region: string; step: string; channel: 'email' | 'linkedin'; subject: string; body: string; score?: number; reasons: string[]; note: string; at: string };

export type Crm = { v: 1; linkedinReplies?: number; rejections?: Rejection[]; leads: Lead[]; sequences: Record<Kind, Step[]>; settings: Settings; found?: Found[]; dismissed?: string[]; lastCheck?: Record<string, string>; shareToken?: string };

/** Level 1 is the first touch (LinkedIn note, LinkedIn message, first email), level 2 the follow-up, level 3 the last offer. */
export const levelOf = (s: Step): 1 | 2 | 3 => s.level ?? (['li-connect', 'li-message', 'email-1'].includes(s.id) ? 1 : s.id === 'email-2' ? 2 : s.id === 'email-3' ? 3 : s.day <= 3 ? 1 : s.day <= 5 ? 2 : 3);
/** The highest level with a step done for this person: 0 means not connected yet. */
export function connectedLevel(l: Lead, seqs: Record<Kind, Step[]>): 0 | 1 | 2 | 3 {
  let top = 0;
  for (const s of seqs[l.kind]) if (l.done[s.id]) top = Math.max(top, levelOf(s));
  return top as 0 | 1 | 2 | 3;
}
/** True when a step on this channel has been done for the person (a LinkedIn note or message; an email), whatever its level. */
export const reachedOn = (l: Lead, seqs: Record<Kind, Step[]>, channel: 'email' | 'linkedin') => seqs[l.kind].some((s) => s.channel === channel && l.done[s.id]);
/** The earliest date a step of this level was done (YYYY-MM-DD), or '' when none was. */
export function levelDate(l: Lead, seqs: Record<Kind, Step[]>, level: 1 | 2 | 3): string {
  return seqs[l.kind].filter((s) => levelOf(s) === level && l.done[s.id]).map((s) => l.done[s.id].at.slice(0, 10)).sort()[0] ?? '';
}
export const STAGE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'Not connected' },
  { id: 'l1', label: 'Level 1 connected' },
  { id: 'l2', label: 'Level 2 connected' },
  { id: 'l3', label: 'Level 3 connected' },
  { id: 'replied', label: 'Replied' },
  { id: 'meeting', label: 'Meeting set' },
] as const;
export type StageTab = (typeof STAGE_TABS)[number]['id'];
export function stageTab(l: Lead | undefined, seqs: Record<Kind, Step[]>): Exclude<StageTab, 'all'> {
  if (!l) return 'new';
  if (['meeting', 'pilot', 'won'].includes(l.stage)) return 'meeting';
  if (l.stage === 'replied') return 'replied';
  const n = connectedLevel(l, seqs);
  return n === 0 ? 'new' : n === 1 ? 'l1' : n === 2 ? 'l2' : 'l3';
}

// ---------- default copy: the Southeast Asia sequence drafted in the project artifact, with the region as a field ----------
const PARTNER: Step[] = [
  { id: 'li-connect', day: 1, channel: 'linkedin', title: 'LinkedIn connection note', body: 'Hi {First Name}, I’m working with Vobiz, the telephony layer behind voice AI teams like Sarvam and Bolna in India, on its {Region} expansion. Would love to connect and learn how {Company} handles calling for its voice agents.' },
  { id: 'li-message', day: 2, channel: 'linkedin', title: 'LinkedIn message', body: 'Thanks for connecting, {First Name}. As voice AI volumes grow, latency, failed connections and spam-flagged numbers often hold back results even when the agent performs well. Would you be open to a 20-minute chat this week or next on how {Company} handles this today?' },
  // Email copy follows the Vobiz team's notes: short (under 90 words), one point (numbers in 130+ countries), a pain-first line, "you/your", a short lowercase
  // subject without numbers or "AI" (three to try, rotated per person), and an offer instead of a call request. No customer names or call volumes.
  { id: 'email-1', day: 3, channel: 'email', title: 'Email', subject: '[[{Company} call path|lag on live calls|where your latency hides]]', body: 'Hi {First Name},\n\n{Opening}Launching a voice agent in a new country usually means a new carrier, new numbers and new delays. Vobiz gives {Company} phone numbers in 130+ countries on one SIP trunk, so you add a market without rebuilding your call path.\n\nWant a test account to try one number?' },
  { id: 'email-2', day: 5, channel: 'email', title: 'Email follow-up', subject: 're: {Company} call path', body: 'Hi {First Name},\n\nMost voice agents hit delays and dropped connections right when real volume arrives. If that sounds like {Company}, I can look at your setup for ten minutes and show where it might be. No slides, just your call path.' },
  { id: 'email-3', day: 7, channel: 'email', title: 'Email: last offer', subject: 'should i close this', body: 'Hi {First Name},\n\nLast note from me. If a new carrier or country is ever slowing {Company} down, reply with the country and I will set up a test account for you to try.' },
];
const ENTERPRISE: Step[] = [
  { id: 'li-connect', day: 1, channel: 'linkedin', title: 'LinkedIn connection note', body: 'Hi {First Name}, I’m working with Vobiz, the telephony layer behind voice AI teams like Sarvam and Bolna in India, on its {Region} expansion. Would love to connect and learn how {Company} handles customer calls today.' },
  { id: 'li-message', day: 2, channel: 'linkedin', title: 'LinkedIn message', body: 'Thanks for connecting, {First Name}. As call volumes grow, latency, failed connections and spam-flagged numbers often hold back results even when the team performs well. Would you be open to a 20-minute chat this week or next on how {Company} handles this today?' },
  { id: 'email-1', day: 3, channel: 'email', title: 'Email', subject: '[[{Company} missed calls|calls nobody answers|where your calls drop]]', body: 'Hi {First Name},\n\n{Opening}When customers see a number they do not know, many do not pick up. Vobiz gives {Company} local phone numbers in 130+ countries, on telephony built to cut delays, failed connections and spam flags.\n\nWant a quick look at your current calling setup to see where calls get lost?' },
  { id: 'email-2', day: 5, channel: 'email', title: 'Email follow-up', subject: 're: {Company} missed calls', body: 'Hi {First Name},\n\nTeams that call customers at scale often lose answered calls to delays, failed connections and spam-flagged numbers. If that sounds like {Company}, I can look at your calling setup for ten minutes and show where. No slides, just your call path.' },
  { id: 'email-3', day: 7, channel: 'email', title: 'Email: last offer', subject: 'should i close this', body: 'Hi {First Name},\n\nLast note from me. If calls to customers in another country or on a new carrier are ever harder than they should be for {Company}, reply with the country and I will set up a test account for you to try.' },
];
export const DEFAULT_SETTINGS: Settings = {
  senderName: '',
  cc: '',
  signature: 'Best,\n{Sender Name}\nConsultant, Vobiz AI',
  whatsapp: 'Hi {First Name}, this is {Sender Name}. I’m working with Vobiz, AI-native telephony for voice AI teams, on its {Region} expansion. Is it OK if I send you a short note on how it could fit {Company}?',
};
export const defaultCrm = (): Crm => ({ v: 1, leads: [], sequences: { partner: structuredClone(PARTNER), enterprise: structuredClone(ENTERPRISE) }, settings: { ...DEFAULT_SETTINGS } });
/** The copy names customers and quotes a call volume that Vobiz has not yet cleared for public use (open item in the project notes). */
export const needsApproval = (text: string) => UNAPPROVED.some(([re]) => re.test(text));
export const COPY_WARNING ='This copy names Sarvam and Bolna and quotes 12–15 million calls a day. The project notes say Vobiz has not yet confirmed it can be used publicly. Get that approved before you send.';

// ---------- places ----------
const SEA = ['singapore', 'malaysia', 'indonesia', 'philippines', 'vietnam', 'viet nam', 'thailand', 'cambodia', 'laos', 'myanmar', 'brunei', 'timor leste'];
const ME = ['united arab emirates', 'uae', 'saudi arabia', 'ksa', 'qatar', 'kuwait', 'bahrain', 'oman', 'turkey', 'turkiye', 'türkiye', 'israel', 'egypt', 'jordan', 'lebanon', 'iraq', 'syria', 'palestine', 'yemen'];
const EU = ['united kingdom', 'uk', 'england', 'scotland', 'ireland', 'netherlands', 'germany', 'france', 'spain', 'italy', 'sweden', 'norway', 'denmark', 'finland', 'poland', 'belgium', 'austria', 'switzerland', 'portugal', 'greece', 'czech republic', 'czechia', 'romania', 'hungary', 'estonia', 'lithuania', 'latvia', 'luxembourg', 'malta', 'cyprus', 'bulgaria', 'croatia', 'slovakia', 'slovenia'];
export function regionOf(country: string): string {
  const c = country.toLowerCase().trim();
  return SEA.includes(c) ? 'Southeast Asia' : ME.includes(c) ? 'Middle East' : EU.includes(c) ? 'Europe' : 'Other';
}

// ---------- ids and text ----------
export const normName = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
export const domainOf = (u: string) => u.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
export const leadId = (l: { email?: string; linkedin?: string; company: string; name: string }) => 'l' + hash((l.email || l.linkedin || `${l.company}|${l.name}`).toLowerCase().replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, ''));

const TOKENS: Record<string, (l: Lead, s: Settings) => string> = {
  firstname: (l) => l.firstName,
  company: (l) => l.company,
  sector: (l) => l.sector,
  country: (l) => l.country,
  region: (l) => l.region,
  title: (l) => l.title ?? '',
  sendername: (_, s) => s.senderName,
  // optional: a first line from the research, or nothing
  opening: (l) => (l.signal ? `I was reading about ${l.company}: ${l.signal.replace(/[.\s]+$/, '').split(/\s+/).slice(0, 14).join(' ')}. ` : ''),
};
const OPTIONAL = new Set(['opening']);
/** Fill {First Name}, {Company}, {Region} and the like. Anything that has no value is reported, never sent as a blank. */
export function render(text: string, lead: Lead, settings: Settings): { text: string; missing: string[] } {
  const missing: string[] = [];
  // [[a|b|c]] is a set of wordings to try: each person gets the same one every time, spread evenly across people
  const pick = (opts: string) => {
    const o = opts.split('|').map((s) => s.trim());
    return o[[...lead.id].reduce((t, ch) => t + ch.charCodeAt(0), 0) % o.length];
  };
  const out = text.replace(/\[\[([^\]]+)\]\]/g, (_, opts: string) => pick(opts)).replace(/\{([A-Za-z _]+)\}/g, (all, raw: string) => {
    const f = TOKENS[raw.toLowerCase().replace(/[ _]/g, '')];
    if (!f) return all;
    const key = raw.toLowerCase().replace(/[ _]/g, '');
    const v = key === 'opening' ? f(lead, settings) : f(lead, settings).trim();
    if (!v && !OPTIONAL.has(key)) missing.push(raw);
    return v || (OPTIONAL.has(key) ? '' : all);
  });
  return { text: out.replace(/\n{3,}/g, '\n\n'), missing: [...new Set(missing)] };
}
export const unknownTokens = (text: string) => [...new Set([...text.matchAll(/\{([A-Za-z _]+)\}/g)].map((m) => m[1]).filter((t) => !TOKENS[t.toLowerCase().replace(/[ _]/g, '')]))];

// ---------- the plan for the day ----------
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const dueDate = (lead: Lead, step: Step) => (lead.startedAt ? addDays(lead.startedAt, step.day - 1) : '');
export type Task = { lead: Lead; step: Step; due: string; overdue: boolean; blocked?: string };
/** Steps that are due on or before `today` for people whose sequence is running and who have not already had that step. */
export function tasksFor(leads: Lead[], seqs: Record<Kind, Step[]>, today: string): Task[] {
  const out: Task[] = [];
  for (const lead of leads) {
    if (!lead.startedAt || !RUNNING.includes(lead.stage)) continue;
    for (const step of seqs[lead.kind]) {
      if (lead.done[step.id]) continue;
      const due = dueDate(lead, step);
      if (due > today) continue;
      const blocked = step.channel === 'email' ? (!lead.email ? 'No email address' : undefined) : !lead.linkedin ? 'No LinkedIn link' : undefined;
      out.push({ lead, step, due, overdue: due < today, blocked });
    }
  }
  return out;
}

export function emptyLead(p: Partial<Lead> & { company: string; name: string }, now: string): Lead {
  const country = p.country ?? '';
  const l: Lead = {
    kind: 'partner', sector: '', firstName: p.name.trim().split(/\s+/)[0] ?? '', stage: 'new', done: {}, log: [], addedAt: now, ...p,
    region: p.region || regionOf(country), country, id: '',
  };
  l.id = leadId(l);
  return l;
}

// ---------- CSV ----------
/** A quote-aware CSV reader (commas, quotes and line breaks inside cells). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') (f += '"', i++);
        else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') (row.push(f), (f = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(f);
      f = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else f += c;
  }
  if (f || row.length) {
    row.push(f);
    if (row.some((x) => x.trim())) rows.push(row);
  }
  return rows;
}
const table = (text: string) => {
  const [head, ...rows] = parseCsv(text);
  const ix = new Map((head ?? []).map((h, i) => [h.trim().toLowerCase(), i]));
  const get = (r: string[], ...names: string[]) => {
    for (const n of names) {
      const i = ix.get(n.toLowerCase());
      if (i !== undefined && r[i]?.trim()) return r[i].trim();
    }
    return '';
  };
  return { has: (n: string) => ix.has(n.toLowerCase()), rows, get };
};

export type CompanyMeta = { sector?: string; country?: string; website?: string };
export type ImportResult = { leads: Lead[]; warnings: string[]; files: string[] };

/**
 * Apollo exports in, leads out. A contacts export (has "Person Linkedin Url") gives the people. A partner list (has "Category Label")
 * and any `known` company facts give each company's sector. Rows with no name or company are skipped and counted.
 */
export function buildImport(files: { name: string; text: string }[], opts: { kind: Kind; sector?: string; known?: Record<string, CompanyMeta> }, now: string): ImportResult {
  const meta = new Map<string, CompanyMeta>();
  for (const [name, v] of Object.entries(opts.known ?? {})) meta.set(normName(name), v);
  const warnings: string[] = [];
  const kinds: string[] = [];
  const contacts: ReturnType<typeof table>[] = [];
  for (const f of files) {
    const t = table(f.text);
    if (t.has('Person Linkedin Url')) (contacts.push(t), kinds.push(`${f.name}: ${t.rows.length} people`));
    else if (t.has('Category Label')) {
      for (const r of t.rows) meta.set(normName(t.get(r, 'Company Name')), { sector: t.get(r, 'Category Label'), country: t.get(r, 'Country'), website: t.get(r, 'Website') });
      kinds.push(`${f.name}: ${t.rows.length} companies with a sector`);
    } else if (t.has('Company Name')) kinds.push(`${f.name}: company list (used only to fill missing websites)`);
    else warnings.push(`${f.name}: not an Apollo contacts export or partner list, skipped.`);
  }
  const leads = new Map<string, Lead>();
  let skipped = 0;
  for (const t of contacts)
    for (const r of t.rows) {
      const first = t.get(r, 'First Name');
      const last = t.get(r, 'Last Name');
      const company = t.get(r, 'Company Name');
      if (!first || !company) {
        skipped++;
        continue;
      }
      const m = meta.get(normName(company));
      const country = t.get(r, 'Company Country', 'Country') || m?.country || '';
      const lead = emptyLead(
        {
          kind: opts.kind, company, name: `${first} ${last}`.trim(), firstName: first, country,
          sector: m?.sector || opts.sector || t.get(r, 'Industry') || '',
          website: t.get(r, 'Website') || m?.website || undefined,
          title: t.get(r, 'Title') || undefined,
          email: t.get(r, 'Email') || undefined,
          emailStatus: t.get(r, 'Email Status') || undefined,
          linkedin: t.get(r, 'Person Linkedin Url') || undefined,
          phone: t.get(r, 'Mobile Phone', 'Work Direct Phone', 'Corporate Phone', 'Company Phone') || undefined,
        },
        now,
      );
      leads.set(lead.id, lead);
    }
  if (skipped) warnings.push(`${skipped} rows had no first name or company and were skipped.`);
  if (!contacts.length) warnings.push('No contacts export found. Add the Apollo contacts CSV (it has a "Person Linkedin Url" column).');
  const noRegion = [...leads.values()].filter((l) => l.region === 'Other').length;
  if (noRegion) warnings.push(`${noRegion} people are in a country outside the three regions; they are filed under "Other".`);
  return { leads: [...leads.values()], warnings, files: kinds };
}

/** Why an email step cannot go to this person right now ('' means it can). The browser previews with it and the server enforces it. */
export function skipReason(l: Lead, step: Step | undefined, s: Settings, o: { allowUnverified?: boolean; test?: boolean } = {}): string {
  if (!step) return 'This list has no such step';
  if (step.channel !== 'email') return 'Not an email step';
  if (!o.test) {
    if (!RUNNING.includes(l.stage)) return 'Already replied or closed';
    if (l.done[step.id]) return 'This step is already done';
    if (!l.email) return 'No email address';
    if (l.emailStatus !== 'Verified' && !o.allowUnverified) return `Email not verified (${l.emailStatus || 'unknown'})`;
  }
  const missing = [...render(step.subject ?? '', l, s).missing, ...render(`${step.body}\n\n${s.signature}`, l, s).missing];
  return missing.length ? `Missing ${[...new Set(missing)].map((m) => `{${m}}`).join(', ')}` : '';
}

// ---------- the draft rubric ----------
export type RubricItem = { id: string; text: string; pts: number; got: number; note: string };
export type Rubric = { score: number; items: RubricItem[]; blocked: string };
export const PASS_MARK = 80;
const PLACEHOLDER = /\[[A-Z][A-Z0-9 ,'’-]{3,}\]|\{[A-Za-z][A-Za-z _]+\}/; // [CAPITALS] or an unfilled {Token}
// Things Vobiz has not yet cleared for outreach (project notes): naming customers, a calls-a-day figure, the whitepaper.
const UNAPPROVED: [RegExp, string][] = [[/sarvam|bolna|ringg|vaani/i, 'customer names'], [/12\s*[–-]\s*15\s*million/i, 'the calls-a-day figure'], [/whitepaper/i, 'the whitepaper offer']];
const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Scores one email against six checks worth 100 points. Sending is blocked below the pass mark, or while it holds unapproved claims or a placeholder. */
export function scoreDraft(d: { subject: string; body: string }, lead: Lead, approved: boolean): Rubric {
  const body = d.body;
  const sigWords = [...new Set((lead.signal ?? '').toLowerCase().match(/[a-z0-9]{5,}/g) ?? [])];
  const hits = sigWords.filter((w) => body.toLowerCase().includes(w)).length;
  const flagged = UNAPPROVED.filter(([re]) => re.test(body)).map(([, name]) => name);
  const hasPlaceholder = PLACEHOLDER.test(body) || PLACEHOLDER.test(d.subject);
  const n = countWords(body.split(/\n\s*(?:best|regards|thanks|cheers)\b/i)[0]); // the sign-off and opt-out line do not count
  const subj = d.subject.replace(new RegExp(lead.company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim(); // the company name is the personal touch, not a word to count
  const sw = countWords(subj);
  const items: RubricItem[] = [
    { id: 'signal', text: 'Opens with a real signal about them', pts: 20, got: hits >= Math.min(2, sigWords.length) && sigWords.length ? 20 : 0, note: lead.signal ? (hits >= Math.min(2, sigWords.length) ? `Uses: “${lead.signal.slice(0, 80)}”` : 'The email does not mention what the research found about them') : 'No research signal on file for this company. Write your own opening line.' },
    { id: 'ask', text: 'One clear offer', pts: 20, got: /\b(test account|quick look|look at your|\d+\s*-?\s*minutes?|ten minutes|call|chat|meeting|demo|let me know|send it over)\b/i.test(body) && (body.match(/\?/g) ?? []).length <= 2 ? 20 : 0, note: 'An offer such as a test account or a quick look at their setup, rather than a request for a call' },
    { id: 'claims', text: 'Only facts Vobiz has approved', pts: 20, got: hasPlaceholder ? 0 : flagged.length && !approved ? 2 : 20, note: hasPlaceholder ? 'A placeholder in capital letters is still in the text' : flagged.length && !approved ? `Not approved yet: ${flagged.join(', ')}` : flagged.length ? `Approved by Vobiz: ${flagged.join(', ')}` : 'No claims that need approval' },
    { id: 'fit', text: lead.kind === 'partner' ? 'Fit line for a partner' : 'Fit line for a customer', pts: 15, got: /\b(sip|local numbers|voice api|telephony|carrier|latency|spam)\b/i.test(body) ? 15 : 0, note: lead.kind === 'partner' ? 'Says what sits underneath their voice product' : 'Says what Vobiz fixes in their calling' },
    { id: 'length', text: '90 words or fewer', pts: 15, got: n <= 90 ? 15 : 0, note: `${n} words before the sign-off` },
    { id: 'subject', text: 'Subject: 2 to 4 words, lowercase, no numbers or “AI”', pts: 10, got: sw >= 2 && sw <= 4 && subj === subj.toLowerCase() && !/\d|\bai\b|!/i.test(subj) ? 10 : 0, note: `${sw} words (not counting their company name)` },
  ];
  const score = items.reduce((t, i) => t + i.got, 0);
  const blocked = hasPlaceholder ? 'a placeholder is still in the text' : flagged.length && !approved ? `it names things Vobiz has not approved (${flagged.join(', ')})` : score < PASS_MARK ? `the score ${score} is below the pass mark of ${PASS_MARK}` : '';
  return { score, items, blocked };
}
