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
export function groundingProblem(s1: string, facts: string[], l: Lead, max = 30): string {
  const hay = `${facts.join(' ')} ${l.company} ${l.country} ${l.title ?? ''}`.toLowerCase();
  const words = s1.trim().split(/\s+/);
  if (words.length < 8 || words.length > max) return `${words.length} words`;
  if (/\b(vobiz|we|our|us)\b|https?:|www\./i.test(s1)) return 'talks about us or links somewhere';
  if (/\+?\d[\d\s().-]{6,}\d|\*\d{3,}/.test(s1)) return 'quotes a phone number';
  // no links of any kind: a name like "Kata.ai" or "botika.online" turns into a link in most mail apps
  if (/@|\b[a-z0-9-]+\.(ai|com|io|co|net|org|app|online|tech|id|sg|my|ph|ae|sa|uk|de|fr|eu|me|so|in)\b/i.test(s1)) return 'contains a web address or something that would show as a link'; // a hotline in the facts is theirs to publish, not ours to quote back
  for (const m of s1.matchAll(/\b[A-Z][A-Za-z0-9&.'-]{2,}\b/g)) if (m.index! > 0 && !hay.includes(m[0].toLowerCase())) return `names "${m[0]}", which is not in our facts`;
  for (const m of s1.matchAll(/\d[\d.,]*/g)) if (!hay.includes(m[0])) return `uses the number ${m[0]}, which is not in our facts`;
  return '';
}

/** A subject the rubric accepts: 2 to 4 words, lowercase, no digits, "AI", Vobiz, the company's name or punctuation. Returns why it is not usable, or ''. */
export function subjectProblem(s: string, l: Lead): string {
  const w = s.trim().split(/\s+/).filter(Boolean);
  if (w.length < 2 || w.length > 4) return `${w.length} words`;
  if (s !== s.toLowerCase() || /[^a-z\s'-]/.test(s)) return 'not plain lowercase words';
  if (/\bai\b|vobiz/i.test(s)) return 'mentions AI or Vobiz';
  const co = l.company.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (co.length > 2 && s.toLowerCase().replace(/[^a-z0-9]/g, '').includes(co)) return 'has the company name';
  return '';
}

// Approved wordings of the middle line and the offer. The facts in each are the same (130+ countries, one SIP trunk, test account or a look at their setup);
// only the phrasing differs, and a person always gets the same one, so the emails in one send are not identical.
const hashOf = (l: Lead) => [...(l.id || `${l.company}${l.name}`)].reduce((t, ch) => t + ch.charCodeAt(0), 0);
const lineFor = (l: Lead): string => {
  const out = OUTCOME[personaOf(l.title)];
  const v = hashOf(l) % 3;
  if (l.kind === 'partner') return [`Vobiz gives your team phone numbers in 130+ countries on one SIP trunk, ${out}.`, `With Vobiz, your team gets phone numbers in 130+ countries on one SIP trunk, ${out}.`, `Vobiz puts phone numbers in 130+ countries on one SIP trunk for your team, ${out}.`][v];
  return [`Vobiz gives your team local phone numbers in 130+ countries, on telephony built to cut delays, failed connections and spam flags, ${out}.`, `With Vobiz, your team gets local phone numbers in 130+ countries on telephony built to cut delays, failed connections and spam flags, ${out}.`, `Vobiz offers local phone numbers in 130+ countries and telephony built to cut delays, failed connections and spam flags, ${out}.`][v];
};
const offerFor = (l: Lead): string => {
  const v = (hashOf(l) + 1) % 3;
  if (l.kind === 'partner') return ['Want a test account to try one number?', 'Happy to set up a test account so you can try one number. Interested?', 'Would a test account to try one number be useful?'][v];
  return ['Want a quick look at your current calling setup to see where calls get lost?', 'Would a quick look at your current calling setup help show where calls get lost?', 'Happy to take a quick look at your calling setup and show where calls get lost. Interested?'][v];
};

const prompt = (l: Lead, facts: string[]) => `You write the first sentence of a cold email from a student who is helping Vobiz, which sells phone numbers and SIP telephony to voice-AI and calling teams.
This sentence shows in the inbox preview next to the subject, so it must make the reader curious enough to open it: a short pointed question or a sharp, concrete observation, not a polite introduction.
Write ONE sentence of 12 to 24 words, speaking to the reader as "you/your", that names something specific this company really does, or a company it works with, taken ONLY from the FACTS.
If the FACTS name a client or partner (a bank, a telco, a platform), name it and say that work is where call connection or going into new countries matters.
Do not mention Vobiz, "we", "our" or "us". No praise. Do not invent any name, number, product or claim. If the FACTS are thin, say in plain words what the company sells.
Also write "note": the same point as ONE complete sentence of 8 to 16 words under 110 characters that starts with "Your" or "You", for a LinkedIn connection request (same rules).
Also write "subject": an email subject line of 2 to 4 words, all lowercase, about what THIS company does or a client it works with (from the FACTS), so no two companies get the same one. No numbers, no "AI", no company name, no "Vobiz", no punctuation. Examples of the style: "bahasa calls abroad", "collections call quality", "carrier for new markets".
Return {"s1":"","note":"","subject":""}.

COMPANY: ${l.company}
COUNTRY: ${l.country}
THEY ARE: ${l.kind === 'partner' ? 'a company that builds or sells voice AI or calling software to other businesses' : 'a business that calls its own customers'}
READER: ${l.title ?? 'a senior person'}
FACTS:
${facts.map((f) => `- ${f}`).join('\n')}`;

/** `connect` and `message` are the LinkedIn connection note and the message after it is accepted; '' when no usable note came back. */
export type Drafted = { ok: true; subject: string; body: string; s1: string; connect: string; message: string } | { ok: false; why: string };

/** Writes this person's first email. Not usable (and nothing saved) when the opening is not grounded or the rubric would block it. */
export async function draftFor(c: Crm, l: Lead, step: Step, s: Settings): Promise<Drafted> {
  if (!s.senderName.trim()) return { ok: false, why: 'Your name is not set in Settings, so the sign-off would be blank' };
  const facts = factsFor(c, l);
  if (!facts.length) return { ok: false, why: 'No facts about this company to write from' };
  let s1 = '';
  let note = '';
  let own = ''; // the subject written for this person, when it passes
  let why = '';
  const clean = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
  // a second ask when the opening is fine but the subject is not usable, so most people get a subject of their own
  for (let i = 0; i < 2 && (!s1 || !own); i++) {
    const r = (await geminiJson(prompt(l, facts))) as { s1?: unknown; note?: unknown; subject?: unknown };
    const raw = clean(r?.subject);
    const sj = /\d/.test(raw) ? '' : raw.toLowerCase().replace(/[^a-z\s'-]+/g, ' ').replace(/\s+/g, ' ').trim(); // "Hotel guest bookings." -> "hotel guest bookings"
    if (!own && sj && !subjectProblem(sj, l)) own = sj;
    const t = clean(r?.s1);
    if (!s1) {
      why = t ? groundingProblem(t, facts, l) : 'No sentence came back';
      if (!why) s1 = t;
    }
    const n = clean(r?.note);
    if (!note && n.length <= 110 && /^you/i.test(n) && !groundingProblem(n, facts, l, 16)) note = n;
  }
  if (!s1) return { ok: false, why };
  // "your team", never the company name: a name that is an ordinary word ("Wonderful") reads wrongly as the object of "gives"
  const line = lineFor(l);
  const offer = offerFor(l);
  const hi = render('Hi {First Name},', l, s).text;
  const me = s.senderName.trim();
  // no "I'm X from Vobiz" opener: the first sentence is what the inbox preview shows, and the signature says who is writing
  const body = `${hi}\n\n${s1}\n\n${line}\n\n${offer}\n\n${render(s.signature, l, s).text}`;
  // the same rule for the subject: keep only the wordings that do not put the company name in
  const subject = own || render((step.subject ?? '').replace(/\[\[([^\]]+)\]\]/g, (all, o: string) => { const k = o.split('|').filter((x) => !/\{company\}/i.test(x)); return k.length ? `[[${k.join('|')}]]` : all; }), l, s).text;
  const r = scoreDraft({ subject, body }, l, false);
  if (r.blocked) return { ok: false, why: `Draft rubric: ${r.blocked}` };
  // LinkedIn, in the team's flow: a short connection note with the same signal, then (once accepted) the chat ask on latency, number performance and call quality
  const first = l.firstName;
  const hook = note || s1; // the short sentence when there is one, else the email's opening (kept if the note still fits in 300)
  const connect = `Hi ${first}, I’m ${me} from the Vobiz GTM team. ${hook.replace(/[.\s]+$/, '')}. Would love to connect.`;
  // a first message that stands alone: it may be sent before (or without) any connection, so it never says "thanks for connecting"
  const message = `Hi ${first}, ${line} ${offer}`; // no intro: your name and role are on your profile
  return { ok: true, subject, body, s1, connect: connect.length <= 300 ? connect : '', message };
}
