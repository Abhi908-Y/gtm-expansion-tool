import { beforeEach, describe, expect, it, vi } from 'vitest';

let reply: unknown = { s1: '' };
vi.mock('../src/research/gemini', () => ({ geminiJson: async () => reply, geminiConfigured: () => null }));

import { defaultCrm, emptyLead, scoreDraft } from '../src/crm/model';
import { draftFor, factsFor, groundingProblem, personaOf } from '../src/crm/personalise';

const NOW = '2026-12-03T10:00:00Z';
const lead = (o: Record<string, unknown> = {}) => emptyLead({ company: 'Kata.ai', name: 'Dana Whitfield', title: 'CTO', country: 'Indonesia', kind: 'partner', email: 'dana@kata.example', emailStatus: 'Verified', signal: 'Conversational AI platform used by Telkomsel and Bank Mandiri', ...o } as any, NOW);
const crm = defaultCrm();
const step = crm.sequences.partner.find((s) => s.id === 'email-1')!;
beforeEach(() => (reply = { s1: '' }));

describe('personalised first emails', () => {
  it('groups titles into the four jobs', () => {
    expect([personaOf('Co-founder'), personaOf('CTO'), personaOf('Head of Product'), personaOf('Head of Partnerships'), personaOf()]).toEqual(['leader', 'tech', 'product', 'ops', 'ops']);
  });
  it('collects the facts we hold about the company', () => {
    expect(factsFor(crm, lead())).toContain('Conversational AI platform used by Telkomel and Bank Mandiri'.replace('Telkomel', 'Telkomsel'));
  });
  it('accepts an opening built only from the facts, and rejects invented names, numbers and talk about us', () => {
    const l = lead();
    const facts = factsFor(crm, l);
    expect(groundingProblem('Your conversational platform already runs for Telkomsel and Bank Mandiri, so every new market adds a carrier to line up.', facts, l)).toBe('');
    expect(groundingProblem('Your platform already runs for Telkomsel and Grab, so every new market adds a carrier to line up.', facts, l)).toMatch(/Grab/);
    expect(groundingProblem('Your platform already handles 4 million calls for Telkomsel every day, which is a lot of volume.', facts, l)).toMatch(/number 4/);
    expect(groundingProblem('We think your platform for Telkomsel is great and want to help you grow here.', facts, l)).toMatch(/us/);
    expect(groundingProblem('Too short.', facts, l)).toMatch(/words/);
  });
  it('writes one email that names the client, keeps the team’s structure and passes the rubric without approval', async () => {
    reply = { s1: 'Your conversational platform already runs for Telkomsel and Bank Mandiri, so every new market adds a carrier to line up.', note: 'Your conversational AI platform serving Telkomsel and Bank Mandiri across Indonesia' };
    const d = await draftFor(crm, lead(), step, { ...crm.settings, senderName: 'Sam' });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.body).toMatch(/^Hi Dana,\n\nYour conversational platform already runs for Telkomsel and Bank Mandiri/);
    expect(d.body).not.toMatch(/part of the GTM team|vobiz\.ai/i);
    expect(d.connect).toBe('Hi Dana, I’m Sam from the Vobiz GTM team. Your conversational AI platform serving Telkomsel and Bank Mandiri across Indonesia. Would love to connect.');
    expect(d.message).toBe('Hi Dana, I’m Sam from the Vobiz GTM team. Vobiz gives your team phone numbers in 130+ countries on one SIP trunk, so you add a country without rebuilding your call path. Want a test account to try one number?');
    expect(d.message).not.toMatch(/connecting/i);
    expect(d.body).toMatch(/Vobiz gives your team phone numbers/);
    expect(`${d.subject} ${d.body} ${d.message}`).not.toMatch(/Kata\.ai (call|phone)|Vobiz gives Kata/);
    expect(d.body).toMatch(/130\+ countries on one SIP trunk, so you add a country without rebuilding your call path\./);
    expect(d.body).toMatch(/Want a test account to try one number\?/);
    expect(d.subject).toMatch(/call path|lag on live calls|where your latency hides/);
  });
  it('writes nothing while the sender name is empty, and the rubric blocks a leftover {Token}', async () => {
    reply = { s1: 'Your conversational platform already runs for Telkomsel and Bank Mandiri, so every new market adds a carrier to line up.' };
    expect(await draftFor(crm, lead(), step, { ...crm.settings, senderName: '' })).toMatchObject({ ok: false });
    expect(scoreDraft({ subject: 'kata call path', body: 'Hi Dana,\n\nBest,\n{Sender Name}' }, lead(), false).blocked).toMatch(/placeholder/);
  });
  it('writes nothing when the model’s sentence names something that is not in the facts', async () => {
    reply = { s1: 'Your conversational platform already runs for Telkomsel and Grab, so every new market adds a carrier to line up.' };
    const d = await draftFor(crm, lead(), step, { ...crm.settings, senderName: 'Sam' });
    expect(d).toMatchObject({ ok: false });
  });
});
