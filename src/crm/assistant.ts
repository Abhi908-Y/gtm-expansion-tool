// What the Ask AI chat knows about the outreach CRM, and who a follow-up email may go to.
// Pure: the same CRM in gives the same text and the same list out. Nothing here sends anything.
import { type Crm, type Lead, RUNNING, STAGES, reachedOn, skipReason } from './model';

export type CrmCtx = { c: Crm; gmail: { connected: boolean } };
export const FOLLOW_UP_MAX = 40; // the CRM sends at most this many emails per call
const DAY = 86_400_000;
const PREV: Record<string, string> = { 'email-2': 'email-1', 'email-3': 'email-2' };
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').slice(0, n);

/** Who can get this follow-up now: emailed the previous step at least `minDays` ago, no reply, no bounce, still being worked, and the email is sendable. */
export function followUpAudience(c: Crm, stepId: string, minDays: number, now = Date.now()) {
  const prev = PREV[stepId];
  const out = { ready: [] as Lead[], tooSoon: 0, closed: 0, blocked: 0, reasons: {} as Record<string, number> };
  if (!prev) return out;
  for (const l of c.leads) {
    const before = l.done[prev];
    const step = c.sequences[l.kind].find((s) => s.id === stepId);
    if (!before || before.how === 'draft' || !step || l.done[stepId]) continue;
    if (l.reply || l.bounced || !RUNNING.includes(l.stage)) out.closed++;
    else if (now - Date.parse(before.at) < minDays * DAY) out.tooSoon++;
    else {
      const why = skipReason(l, step, c.settings);
      const key = why.replace(/\(.*\)/, '').trim();
      if (why) (out.blocked++, (out.reasons[key] = (out.reasons[key] ?? 0) + 1));
      else out.ready.push(l);
    }
  }
  return out;
}

export function crmSummary({ c, gmail }: CrmCtx, now = Date.now()): string {
  const L = ['\n\n# OUTREACH CRM (live numbers from the team’s CRM, read when this question was asked)'];
  L.push(gmail.connected ? 'Gmail: connected' : 'Gmail: NOT connected, so emails cannot be sent and replies cannot be checked');
  const n = c.leads.length;
  if (!n) return L.join('\n') + '\nThe CRM has no people yet.';
  const seqs = c.sequences;
  const replied = c.leads.filter((l) => l.reply || l.stage === 'replied');
  L.push(`People in the CRM: ${n} (${c.leads.filter((l) => l.kind === 'partner').length} partners, ${c.leads.filter((l) => l.kind === 'enterprise').length} customers)`);
  L.push('By stage: ' + STAGES.map((s) => `${s.label} ${c.leads.filter((l) => l.stage === s.id).length}`).join(', '));
  L.push(`Reached on LinkedIn: ${c.leads.filter((l) => reachedOn(l, seqs, 'linkedin')).length}. Emailed: ${c.leads.filter((l) => reachedOn(l, seqs, 'email')).length}. Emails that bounced: ${c.leads.filter((l) => l.bounced).length}.`);
  const steps = [...new Set([...seqs.partner, ...seqs.enterprise].map((s) => s.id))];
  L.push('Steps done (people): ' + steps.map((id) => `${id} ${c.leads.filter((l) => l.done[id]).length}`).join(', '));
  L.push(`Replies recorded: ${replied.length}`);
  for (const l of replied.sort((a, b) => (b.reply?.at ?? '').localeCompare(a.reply?.at ?? '')).slice(0, 30)) L.push(`- ${l.name}${l.title ? `, ${l.title}` : ''} at ${l.company} (${l.country}), stage ${l.stage}${l.reply ? `, ${l.reply.at.slice(0, 10)}: "${clip(l.reply.snippet, 200)}"` : ''}`);
  for (const id of ['email-2', 'email-3']) {
    const a = followUpAudience(c, id, 3, now);
    L.push(`Follow-up ${id}: ${a.ready.length} people can get it now (emailed at least 3 days ago, no reply); ${a.tooSoon} emailed less than 3 days ago; ${a.blocked} cannot be emailed (${Object.entries(a.reasons).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}).`);
  }
  const recent = c.leads.flatMap((l) => l.log.map((e) => ({ ...e, who: `${l.name} (${l.company})` }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15);
  if (recent.length) L.push('Latest activity:', ...recent.map((e) => `- ${e.at.slice(0, 10)} ${e.who}: ${clip(e.text, 140)}`));
  return L.join('\n').slice(0, 12000);
}
