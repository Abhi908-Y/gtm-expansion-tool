// One email per person, opened with what that company's own signals say (a client it works with, what it sells). Only the opening line is written
// by the model, and only from the facts we hold; the rest is the Vobiz team's reviewed structure (one point, an offer, short), so the claims stay approved.
import { sameCompany } from '../components/vobiz/rows';
import { geminiJson } from '../research/gemini';
import { allAccounts } from '../vobiz/accounts';
import { type Crm, type Lead, type Settings, type Step, render, scoreDraft } from './model';

type Persona = 'leader' | 'tech' | 'product' | 'ops';
export const personaOf = (title = ''): Persona => (/found|\bceo\b|chief exec|managing director|owner|president/i.test(title) ? 'leader' : /\bcto\b|tech|engineer|\bai\b|data|digital/i.test(title) ? 'tech' : /product/i.test(title) ? 'product' : 'ops');
// what the reader of each job cares about, in the team's own terms (numbers, carrier, call path); no new claims
const OUTCOME: Record<Persona, string> = { leader: 'so a new market is a number, not a project', tech: 'so you add a country without rebuilding your call path', product: 'so launching in a market does not wait on telephony', ops: 'so more of your calls get answered' };

const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
/** Everything we know about this company that a sentence may rely on. */
export function factsFor(c: Crm, l: Lead): string[] {
  const out: string[] = [];
  if (l.signal) out.push(l.signal);
  for (const a of allAccounts) {
    if (!sameCompany(a.company, l.company)) continue;
    if (a.profile) out.push(a.profile);
    if (a.signal && !/^Why it may fit \(/.test(a.signal)) out.push(a.signal);
    if (a.competitor) out.push(`Client of ${a.competitor}`);
    if (a.quote) out.push(a.quote);
    break;
  }
  const f = (c.found ?? []).find((x) => sameCompany(x.company, l.company));
  if (f) out.push(f.what ?? '', f.quote ?? '');
  if (l.sector) out.push(`Sector: ${l.sector}`);
  return [...new Set(out.filter(Boolean).map((s) => clip(s, 260)))].slice(0, 6);
}

/** The opening may use only names, numbers and words that appear in the facts. Returns why it is not usable, or ''. */
export function groundingProblem(s1: string, facts: string[], l: Lead): string {
  const hay = `${facts.join(' ')} ${l.company} ${l.country} ${l.title ?? ''}`.toLowerCase();
  const words = s1.trim().split(/\s+/);
  if (words.length < 8 || words.length > 30) return `${words.length} words`;
  if (/\b(vobiz|we|our|us)\b|https?:|www\./i.test(s1)) return 'talks about us or links somewhere';
  for (const m of s1.matchAll(/\b[A-Z][A-Za-z0-9&.'-]{2,}\b/g)) if (m.index! > 0 && !hay.includes(m[0].toLowerCase())) return `names "${m[0]}", which is not in our facts`;
  for (const m of s1.matchAll(/\d[\d.,]*/g)) if (!hay.includes(m[0])) return `uses the number ${m[0]}, which is not in our facts`;
  return '';
}

const prompt = (l: Lead, facts: string[]) => `You write the first sentence of a cold email from a student who is helping Vobiz, which sells phone numbers and SIP telephony to voice-AI and calling teams.
Write ONE sentence of 14 to 26 words, speaking to the reader as "you/your", that names something specific this company really does, or a company it works with, taken ONLY from the FACTS.
If the FACTS name a client or partner (a bank, a telco, a platform), name it and say that work is where call connection or going into new countries matters.
Do not mention Vobiz, "we", "our" or "us". No praise. Do not invent any name, number, product or claim. If the FACTS are thin, say in plain words what the company sells.
Return {"s1":""}.

COMPANY: ${l.company}
COUNTRY: ${l.country}
THEY ARE: ${l.kind === 'partner' ? 'a company that builds or sells voice AI or calling software to other businesses' : 'a business that calls its own customers'}
READER: ${l.title ?? 'a senior person'}
FACTS:
${facts.map((f) => `- ${f}`).join('\n')}`;

export type Drafted = { ok: true; subject: string; body: string; s1: string } | { ok: false; why: string };

/** Writes this person's first email. Not usable (and nothing saved) when the opening is not grounded or the rubric would block it. */
export async function draftFor(c: Crm, l: Lead, step: Step, s: Settings): Promise<Drafted> {
  const facts = factsFor(c, l);
  if (!facts.length) return { ok: false, why: 'No facts about this company to write from' };
  let s1 = '';
  let why = '';
  for (let i = 0; i < 2 && !s1; i++) {
    const r = (await geminiJson(prompt(l, facts))) as { s1?: unknown };
    const t = typeof r?.s1 === 'string' ? r.s1.trim().replace(/\s+/g, ' ') : '';
    why = t ? groundingProblem(t, facts, l) : 'No sentence came back';
    if (!why) s1 = t;
  }
  if (!s1) return { ok: false, why };
  const company = l.company;
  const line = l.kind === 'partner' ? `Vobiz gives ${company} phone numbers in 130+ countries on one SIP trunk, ${OUTCOME[personaOf(l.title)]}.` : `Vobiz gives ${company} local phone numbers in 130+ countries, on telephony built to cut delays, failed connections and spam flags, ${OUTCOME[personaOf(l.title)]}.`;
  const offer = l.kind === 'partner' ? 'Want a test account to try one number?' : 'Want a quick look at your current calling setup to see where calls get lost?';
  const hi = render('Hi {First Name},', l, s).text;
  const body = `${hi}\n\n${s1}\n\n${line}\n\n${offer}\n\n${render(s.signature, l, s).text}`;
  const subject = render(step.subject ?? '', l, s).text;
  const r = scoreDraft({ subject, body }, l, false);
  return r.blocked ? { ok: false, why: `Draft rubric: ${r.blocked}` } : { ok: true, subject, body, s1 };
}
