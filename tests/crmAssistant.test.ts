import { describe, expect, it } from 'vitest';
import { crmSummary, followUpAudience } from '../src/crm/assistant';
import { defaultCrm, emptyLead, type Lead } from '../src/crm/model';

const NOW = Date.parse('2026-03-10T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const person = (name: string, o: Partial<Lead> = {}) => emptyLead({ company: `${name} Co`, name, email: `${name.toLowerCase()}@x.com`, emailStatus: 'Verified', country: 'Singapore', ...o }, daysAgo(30));
const emailed = (name: string, days: number, o: Partial<Lead> = {}) => person(name, { stage: 'contacted', done: { 'email-1': { at: daysAgo(days), how: 'sent', thread: 't' + name } }, ...o });

describe('followUpAudience', () => {
  const c = defaultCrm();
  c.settings.senderName = 'Abhi';
  c.leads = [
    emailed('Old', 5),
    emailed('Fresh', 1),
    emailed('Replied', 6, { stage: 'replied', reply: { at: daysAgo(2), snippet: 'yes' } }),
    emailed('Bounced', 6, { bounced: true }),
    emailed('Unverified', 6, { emailStatus: 'Guessed' }),
    emailed('Done', 6, { done: { 'email-1': { at: daysAgo(6), how: 'sent' }, 'email-2': { at: daysAgo(1), how: 'sent' } } }),
    person('NeverEmailed'),
  ];
  const a = followUpAudience(c, 'email-2', 3, NOW);
  it('picks only people emailed long enough ago, who have not replied, bounced or been sent it already', () => {
    expect(a.ready.map((l) => l.name)).toEqual(['Old']);
    expect(a.tooSoon).toBe(1);
    expect(a.closed).toBe(2);
    expect(a.blocked).toBe(1);
  });
  it('refuses a step that has no earlier email', () => expect(followUpAudience(c, 'email-1', 3, NOW).ready).toEqual([]));
  it('puts the counts and the replies in the text the chat reads', () => {
    const t = crmSummary({ c, gmail: { connected: true } }, NOW);
    expect(t).toContain('Replies recorded: 1');
    expect(t).toContain('Replied at Replied Co');
    expect(t).toContain('1 people can get it now');
  });
});
