import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, describe, expect, it, vi } from 'vitest';

const sent: string[] = [];
const broken = new Set<string>(); // threads Gmail refuses to return
const threads: Record<string, { id: string; internalDate: string; snippet: string; payload: { headers: { name: string; value: string }[] } }[]> = {};
vi.mock('../src/google', async (orig) => ({
  ...(await orig<typeof import('../src/google')>()),
  accessFor: async () => 'token',
  gmailStatus: async () => ({ configured: true, connected: true, email: 'me@example.com' }),
  sendRaw: async (_: string, raw: string) => (sent.push(raw), { id: `m${sent.length}`, thread: `t${sent.length}` }),
  createDraft: async () => 'd1',
  // the search: any thread holding a message not from me
  threadsWithMailSince: async () => new Set(Object.entries(threads).filter(([, ms]) => ms.some((m) => !/me@example\.com/.test(m.payload.headers[0]?.value ?? ''))).map(([id]) => id)),
  getThread: async (_: string, id: string) => {
    if (broken.has(`quota:${id}`)) throw new Error("Quota exceeded for quota metric 'Total Query Cost' and limit 'Units per minute per user'");
    if (broken.has(id)) throw new Error('Requested entity was not found.');
    return threads[id] ?? [];
  },
}));

vi.mock('../src/vobiz/discover', async (orig) => {
  const m = await orig<typeof import('../src/vobiz/discover')>();
  return {
    ...m,
    // stands in for the page check: keeps whatever is not already known
    qualifyAll: async (list: any[], region: string, _g: string, k: any, via: string) => {
      const found = list.filter((c) => !m.isKnown(k, c.company, m.domainFromUrl(c.website))).map((c) => ({ id: 'f' + c.company.toLowerCase().replace(/[^a-z]/g, ''), region, kind: 'partner', sector: 'Voice AI agent builder', company: c.company, country: c.country, website: c.website, foundAt: 'x', via }));
      return { found, known: list.length - found.length, dropped: 0 };
    },
  };
});
vi.mock('../src/research/gemini', async (orig) => ({ ...(await orig<typeof import('../src/research/gemini')>()), geminiJson: async () => ({ companies: [{ company: 'Verbex.ai', website: 'verbex.ai', about: 'Voice AI platform' }, { company: 'WIZ.AI', website: 'wiz.ai' }] }) }));

import { crmAct } from '../src/crm/actions';
import { type Crm, connectedLevel, defaultCrm, emptyLead, levelDate, levelOf, reachedOn, render, scoreDraft, stageTab } from '../src/crm/model';
import { trackerFile, TRACKER_HEAD } from '../src/components/vobiz/tracker';
import { buildRows, type Account } from '../src/components/vobiz/rows';
import { recheckPlan } from '../src/vobiz/groups';

const ws = randomBytes(16).toString('hex');
afterAll(() => rmSync(`data/plans/${ws}`, { recursive: true, force: true }));
const act = (a: string, b: any = {}) => crmAct(ws, a, b) as Promise<any>;
const NOW = '2026-12-02T10:00:00.000Z';
const seqs = defaultCrm().sequences;
const person = (o: Record<string, unknown> = {}) => emptyLead({ company: 'WIZ.AI', name: 'Dana Whitfield', country: 'Singapore', email: 'dana@wizai.example', emailStatus: 'Verified', signal: 'Voice agents for banks, telcos and insurers', ...o } as any, NOW);

describe('levels and stage tabs', () => {
  it('puts the first touches at level 1, the follow-up at 2 and the last offer at 3', () => {
    expect(seqs.partner.map((s) => levelOf(s))).toEqual([1, 1, 1, 2, 3]);
  });
  it('is not connected until a step is done, then follows the highest level; a reply or meeting overrides it', () => {
    const l = person();
    expect(stageTab(l, seqs)).toBe('new');
    l.done['li-connect'] = { at: '2026-12-02T10:00:00Z', how: 'manual' };
    expect(stageTab(l, seqs)).toBe('l1');
    l.done['email-2'] = { at: '2026-12-05T09:00:00Z', how: 'sent' };
    expect(connectedLevel(l, seqs)).toBe(2);
    expect(stageTab(l, seqs)).toBe('l2');
    expect(levelDate(l, seqs, 1)).toBe('2026-12-02');
    expect(levelDate(l, seqs, 3)).toBe('');
    expect(stageTab({ ...l, stage: 'replied' }, seqs)).toBe('replied');
    expect(stageTab({ ...l, stage: 'meeting' }, seqs)).toBe('meeting');
    expect(stageTab(undefined, seqs)).toBe('new');
  });
  it('tells a LinkedIn first round from an email one', () => {
    const l = person();
    l.done['li-connect'] = { at: '2026-12-05T10:00:00Z', how: 'manual' };
    expect([reachedOn(l, seqs, 'linkedin'), reachedOn(l, seqs, 'email')]).toEqual([true, false]);
    l.done['email-1'] = { at: '2026-12-06T10:00:00Z', how: 'sent' };
    expect(reachedOn(l, seqs, 'email')).toBe(true);
  });
});

describe('the draft rubric', () => {
  const good = { subject: 'wiz.ai call path', body: 'Hi Dana,\n\nI was reading about WIZ.AI: voice agents for banks, telcos and insurers. Vobiz gives you local numbers in 130+ countries on one SIP trunk.\n\nWant a test account to try one number?\n\nBest,\nSam\n\nIf this is not relevant, just tell me and I will not write again.' };
  it('passes a short, personal, approved email with one ask', () => {
    const r = scoreDraft(good, person(), true);
    expect(r.score).toBe(100);
    expect(r.blocked).toBe('');
  });
  it('the default emails pass the rubric as written, with no approval needed, and the subject wording rotates between people', () => {
    const st = defaultCrm().settings;
    const subjects = new Set<string>();
    for (const kind of ['partner', 'enterprise'] as const)
      for (const step of seqs[kind].filter((s) => s.channel === 'email')) {
        for (let i = 0; i < 6; i++) {
          const p = person({ kind, name: `Person Number${'abcdefg'[i]} Smith`, email: `p${i}@kata.example`, company: 'Kata Voice' });
          const d = { subject: render(step.subject ?? '', p, st).text, body: render(`${step.body}\n\n${st.signature}`, p, { ...st, senderName: 'Sam' }).text };
          const r = scoreDraft(d, p, false);
          expect(r.blocked, `${kind} ${step.id}: ${d.subject}`).toBe('');
          if (step.id === 'email-1') subjects.add(d.subject);
        }
      }
    expect(subjects.size).toBeGreaterThan(3);
  });
  it('blocks customer names and the calls-a-day figure until Vobiz has approved them', () => {
    const d = { ...good, body: good.body + '\nWe power 12–15 million calls a day for Sarvam and Bolna.' };
    expect(scoreDraft(d, person(), false).blocked).toMatch(/not approved/);
    expect(scoreDraft(d, person(), true).blocked).toBe('');
  });
  it('blocks a placeholder, and marks down a missing signal, a long email or a long subject', () => {
    expect(scoreDraft({ ...good, body: good.body + ' [RATE CARD TO CONFIRM]' }, person(), true).blocked).toMatch(/placeholder/);
    const none = scoreDraft(good, person({ signal: undefined }), true);
    expect(none.items.find((i) => i.id === 'signal')!.got).toBe(0);
    const long = scoreDraft({ subject: 'Better AI voice outcomes for 2027', body: good.body.replace('\n\nBest,', ' word'.repeat(100) + '\n\nBest,') }, person(), true);
    expect(long.items.find((i) => i.id === 'length')!.got).toBe(0);
    expect(long.items.find((i) => i.id === 'subject')!.got).toBe(0);
    expect(long.blocked).toMatch(/below the pass mark|^$/);
  });
});

describe('the outreach rows and the Excel file', () => {
  const accounts: Account[] = [
    { region: 'Southeast Asia', kind: 'partner', sector: 'Voice AI agent builder', company: 'WIZ.AI', country: 'Singapore', profile: 'Voice agents for banks', signal: 'Needs a carrier in every market', strength: 'high', strengthLabel: 'Strong', source: 'partner-target', website: 'wiz.ai' },
    { region: 'Southeast Asia', kind: 'enterprise', sector: 'BFSI', company: 'Tala', country: 'Philippines', signal: 'Targets 4.5M customers', strength: 'high', strengthLabel: 'Strong', source: 'prospect' },
    { region: 'Middle East', kind: 'partner', sector: 'Voice AI agent builder', company: 'Edesy', country: 'UAE', signal: 'Sells in the Gulf', strength: 'high', strengthLabel: 'Strong', source: 'project-notes' },
  ];
  const crm: Crm = defaultCrm();
  const dana = person();
  dana.done['li-connect'] = { at: '2026-12-02T10:20:00Z', how: 'manual' };
  dana.done['email-1'] = { at: '2026-12-03T10:14:00Z', how: 'sent' };
  crm.leads.push(dana);

  it('lists every company, with its person where there is one, per region', () => {
    const sea = buildRows(accounts, crm, 'Southeast Asia');
    expect(sea.map((r) => r.company)).toEqual(['WIZ.AI', 'Tala']);
    expect(sea[0].lead?.name).toBe('Dana Whitfield');
    expect(sea[1].lead).toBeUndefined();
    expect(buildRows(accounts, crm, 'Middle East').map((r) => r.company)).toEqual(['Edesy']);
  });
  it('shows a person at an all-regions platform under their own region only, so nothing is counted three times', () => {
    const vapi: Account = { region: 'All regions', kind: 'partner', sector: 'Voice AI platforms (global)', company: 'Vapi', country: 'Global', signal: 'Voice AI platform', strength: 'high', strengthLabel: 'Strong', source: 'partner-target' };
    const c2: Crm = { ...defaultCrm(), leads: [person({ company: 'Vapi', name: 'Nikhil Gupta', region: 'Southeast Asia', country: 'Global' })] };
    const per = (r: string) => buildRows([vapi], c2, r).filter((x) => x.lead).length;
    expect([per('Southeast Asia'), per('Middle East'), per('Europe')]).toEqual([1, 0, 0]);
    expect(buildRows([vapi], c2, 'Europe').map((r) => r.company)).toEqual(['Vapi']); // the company itself is still listed
  });
  it('counts a person once when the same company is listed twice under slightly different names', () => {
    const a: Account = { region: 'Europe', kind: 'partner', sector: 'Voice AI', company: 'Parloa', country: 'Germany', signal: 'Voice AI', strength: 'high', strengthLabel: 'Strong', source: 'partner-target' };
    const c2: Crm = { ...defaultCrm(), leads: [person({ company: 'Parloa', name: 'Malte K', region: 'Europe', country: 'Germany' })] };
    const rows = buildRows([a, { ...a, company: 'Parloa GmbH' }], c2, 'Europe');
    expect(rows.filter((x) => x.lead)).toHaveLength(1);
    expect(rows.map((r) => r.company)).toEqual(['Parloa', 'Parloa GmbH']);
  });
  it('writes separate yes/no and date columns for each level, and a sheet per region', () => {
    const f = trackerFile(crm, accounts);
    const files = unzipSync(f.data as Uint8Array);
    const wb = strFromU8(files['xl/workbook.xml']);
    for (const name of ['Southeast Asia', 'Middle East', 'Europe', 'All regions']) expect(wb).toContain(`name="${name}"`);
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
    for (const h of TRACKER_HEAD) expect(sheet).toContain(h);
    expect(TRACKER_HEAD.slice(5)).toEqual(['Level 1 connect done', 'Level 1 connect date', 'Level 2 connect done', 'Level 2 connect date', 'Level 3 connect done', 'Level 3 connect date']);
    expect(sheet).toContain('2026-12-02'); // level 1: the earliest of the LinkedIn note and the email
    expect(sheet).not.toContain('2026-12-03');
    expect(sheet).toContain('Partner company');
    expect(sheet).toContain('Customer company');
  });
});

describe('recheck and found accounts', () => {
  it('plans every country against each kind, quick or full', () => {
    expect(recheckPlan('Southeast Asia', 'partner', 'quick')).toHaveLength(12);
    expect(recheckPlan('Southeast Asia', 'both', 'quick').length).toBe(30);
    expect(recheckPlan('Middle East', 'enterprise', 'full').length).toBe(5 * 9);
    expect(recheckPlan('Nowhere', 'both', 'quick')).toEqual([]);
  });
  it('stores found accounts once, validated, and does not bring back a dismissed one', async () => {
    const f = { id: 'fabc', region: 'Southeast Asia', kind: 'partner', sector: 'Voice AI agent builder', company: 'Newco Voice', country: 'Singapore', website: 'https://newco.example/', quote: 'We build voice agents for contact centres.', via: 'web' };
    expect(await act('foundAdd', { region: 'Southeast Asia', found: [f, { ...f, id: 'bad', website: 'javascript:alert(1)' }, { ...f, id: 'fabc' }] })).toMatchObject({ added: 1 });
    const crm = (await act('load')).crm as Crm;
    expect(crm.found).toHaveLength(1);
    expect(crm.found![0]).toMatchObject({ company: 'Newco Voice', via: 'web' });
    expect(crm.lastCheck?.['Southeast Asia']).toBeTruthy();
    await act('foundSeen', { ids: ['fabc'] });
    expect((await act('load')).crm.found[0].seen).toBe(true);
    await act('foundDismiss', { ids: ['fabc'] });
    expect(await act('foundAdd', { found: [f] })).toMatchObject({ added: 0 });
  });
});

describe('sending is gated by the rubric, and replies are read from Gmail', () => {
  const lead = { first: 'Dana', last: 'Whitfield', company: 'WIZ.AI', email: 'dana@wizai.example' };
  const seed = async () => {
    const csv = `First Name,Last Name,Title,Company Name,Email,Email Status,Person Linkedin Url,Website,Company Country\n${lead.first},${lead.last},COO,${lead.company},${lead.email},Verified,http://www.linkedin.com/in/dana-w-demo,wiz.ai,Singapore`;
    const { buildImport } = await import('../src/crm/model');
    const leads = buildImport([{ name: 'c.csv', text: csv }], { kind: 'partner' }, NOW).leads.map((l) => ({ ...l, signal: 'Voice agents for banks, telcos and insurers' }));
    await act('import', { leads });
    await act('settings', { senderName: 'Sam Seller', cc: '', signature: '', whatsapp: '', approved: false });
    return (await act('load')).crm.leads[0] as ReturnType<typeof person>;
  };
  it('refuses to send copy that names customers until it is approved, then sends, and reads the reply', async () => {
    const l = await seed();
    // the default copy makes no claims that need approval; this edit names customers, which does
    await act('saveDraft', { id: l.id, step: 'email-1', subject: 'wiz.ai call path', body: 'Hi Dana,\n\nI was reading about WIZ.AI: voice agents for banks, telcos and insurers. Sarvam and Bolna run their calls on Vobiz telephony. Want a test account to try one number?\n\nBest,\nSam Seller\n\nIf this is not relevant, just tell me and I will not write again.' });
    const blocked = await act('send', { ids: [l.id], step: 'email-1', mode: 'send', confirm: true });
    expect(blocked.results[0].note).toMatch(/Blocked by the draft rubric/);
    expect(sent).toHaveLength(0);
    await act('settings', { senderName: 'Sam Seller', cc: '', signature: '', whatsapp: '', approved: true });
    const ok = await act('send', { ids: [l.id], step: 'email-1', mode: 'send', confirm: true });
    expect(ok.results[0].status).toBe('sent');
    const after = (await act('load')).crm.leads[0];
    const thread = after.done['email-1'].thread;
    expect(thread).toBeTruthy();
    // no reply yet
    threads[thread] = [{ id: 'a', internalDate: String(Date.now()), snippet: 'sent', payload: { headers: [{ name: 'From', value: 'Sam <me@example.com>' }] } }];
    expect((await act('sync')).replied).toBe(0);
    // an out-of-office note is not an answer
    threads[thread].push({ id: 'o', internalDate: String(Date.now() + 500), snippet: 'I am away until Monday', payload: { headers: [{ name: 'From', value: 'Dana <dana@wizai.example>' }, { name: 'Subject', value: 'Automatic reply: wiz.ai call path' }] } });
    expect((await act('sync')).replied).toBe(0);
    // a thread Gmail will not return is skipped and counted, not a failure of the whole check
    broken.add(thread);
    expect(await act('sync')).toMatchObject({ ok: true, replied: 0, failed: 1, why: expect.stringMatching(/not found/) });
    broken.delete(thread);
    // Gmail's per-minute limit stops the check at once instead of asking for every other thread
    broken.add(`quota:${thread}`);
    broken.add(thread);
    expect(await act('sync')).toMatchObject({ ok: true, failed: 1, limited: true, why: expect.stringMatching(/Quota/) });
    broken.clear();
    // they answer
    threads[thread].push({ id: 'b', internalDate: String(Date.now() + 1000), snippet: 'Thanks, open to a call. Send rate cards?', payload: { headers: [{ name: 'From', value: 'Dana <dana@wizai.example>' }] } });
    const r = await act('sync');
    expect(r.replied).toBe(1);
    const done = (await act('load')).crm.leads[0];
    expect(done.stage).toBe('replied');
    expect(done.reply.snippet).toMatch(/rate cards/);
  });
  it('uses the person’s own edit of an email, and the rubric still applies to it', async () => {
    const l = (await act('load')).crm.leads[0];
    await act('saveDraft', { id: l.id, step: 'email-2', subject: 'Quick follow up', body: 'Hi Dana, a short follow up. [RATE CARD TO CONFIRM] Call on Tuesday?' });
    const reset = await act('update', { ids: [l.id], patch: { stage: 'contacted' } });
    expect(reset.ok).toBe(true);
    const r = await act('send', { ids: [l.id], step: 'email-2', mode: 'send', confirm: true });
    expect(r.results[0].note).toMatch(/placeholder/);
  });
});

describe('the read-only share link', () => {
  it('opens the CRM behind it, a new link replaces the old one, and turning it off closes it', async () => {
    const { sharedCrm } = await import('../src/crm/actions');
    const a = (await act('share', { op: 'on' })).token as string;
    expect(a).toMatch(/^[a-f0-9]{36}$/);
    expect((await sharedCrm(a))?.leads.length).toBeGreaterThan(0);
    const b = (await act('share', { op: 'on' })).token as string;
    expect(b).not.toBe(a);
    expect(await sharedCrm(a)).toBeNull();
    expect(await sharedCrm(b)).not.toBeNull();
    expect((await act('share', { op: 'off' })).token).toBeNull();
    expect(await sharedCrm(b)).toBeNull();
    expect(await sharedCrm('../../etc/passwd')).toBeNull();
    expect(await sharedCrm('0'.repeat(36))).toBeNull();
  });
});

describe('Apollo in bulk', () => {
  const calls: string[] = [];
  const stub = (handler: (url: string) => unknown) => vi.stubGlobal('fetch', async (u: string) => (calls.push(u), new Response(JSON.stringify(handler(u)), { status: 200 })));
  const row = { company: 'Newco Voice', website: 'https://newco.example', kind: 'partner', region: 'Southeast Asia', sector: 'Voice AI agent builder', country: 'Singapore', signal: 'Builds voice agents' };
  it('finds the right people for each selected company, gets their emails, and adds them once', async () => {
    process.env.APOLLO_API_KEY = 'k';
    stub((u) => (u.includes('mixed_people/api_search') ? { people: [{ id: 'p1', first_name: 'Ana', title: 'CEO', has_email: true }, { id: 'p2', first_name: 'Ben', title: 'CTO', has_email: false }, { id: 'p3', first_name: 'Cy', title: 'COO', has_email: true }] } : { person: { first_name: u.includes('p1') ? 'Ana' : 'Cy', last_name: 'Tan', title: 'CEO', email: u.includes('p1') ? 'ana@newco.example' : 'cy@newco.example', email_status: 'verified', linkedin_url: 'http://www.linkedin.com/in/' + (u.includes('p1') ? 'ana' : 'cy') } }));
    const r = await act('apolloContacts', { per: 2, companies: [row] });
    expect(r).toMatchObject({ added: 2, credits: 2, limited: false });
    const leads = (await act('load')).crm.leads.filter((l: any) => l.company === 'Newco Voice');
    expect(leads.map((l: any) => l.email).sort()).toEqual(['ana@newco.example', 'cy@newco.example']);
    expect(leads[0].signal).toBe('Builds voice agents'); // people with an email come first
    const again = await act('apolloContacts', { per: 2, companies: [row] });
    expect(again.added).toBe(0);
    expect(again.results[0].note).toMatch(/Already in the list/);
  });
  it('looks the website up by name when there is none, and says so when it cannot', async () => {
    stub((u) => (u.includes('mixed_companies/search') ? { organizations: [] } : { people: [] }));
    const r = await act('apolloContacts', { per: 1, companies: [{ ...row, company: 'Ghost Co', website: '' }] });
    expect(r.added).toBe(0);
    expect(r.credits).toBe(1);
    expect(r.results[0].note).toMatch(/No website/);
  });
  it('fills a region from Apollo with companies that are not on the list yet, then stores them', async () => {
    stub(() => ({ organizations: [{ name: 'WIZ.AI', website_url: 'http://www.wiz.ai' }, { name: 'Fresh Voice Ltd', website_url: 'https://freshvoice.example', short_description: 'Voice bots' }] }));
    process.env.APOLLO_API_KEY = 'k';
    const r = await act('recheck', { region: 'Southeast Asia', country: 'Singapore', group: 'voice-ai', mode: 'apollo' });
    expect(r.found.map((f: any) => f.company)).toEqual(['Fresh Voice Ltd']); // WIZ.AI is already known
    expect(r.found[0]).toMatchObject({ via: 'apollo', kind: 'partner', region: 'Southeast Asia' });
    expect((await act('foundAdd', { region: 'Southeast Asia', found: r.found })).added).toBe(1);
  });
  it('asks Apollo’s assistant, reads its answer, and keeps only companies that are not on the list', async () => {
    process.env.APOLLO_API_KEY = 'k';
    stub((u) => (u.includes('agents/task') ? { task_id: 't1', next_action: 'poll_again', poll_after_ms: 1, messages: [{ role: 'assistant', content: 'Searching…' }] } : { task_id: 't1', next_action: 'inspect_and_decide', cursor: 3, messages: [{ role: 'assistant', content: 'Here are the companies I found. '.repeat(10) }] }));
    const r = await act('recheck', { region: 'Southeast Asia', country: 'Singapore', group: 'voice-ai', mode: 'ai' });
    expect(r.found.map((f: any) => f.company)).toEqual(['Verbex.ai']); // WIZ.AI is already known
    expect(r.found[0].via).toBe('apollo-ai');
    expect(calls.some((u) => u.includes('agents/poll_task'))).toBe(true);
    expect(calls.find((u) => u.includes('agents/task'))).toBeTruthy();
  });
  it('refuses to run without the key', async () => {
    delete process.env.APOLLO_API_KEY;
    await expect(act('apolloContacts', { companies: [row] })).rejects.toThrow(/not connected/);
    vi.unstubAllGlobals();
  });
});

describe('sending from a second address', () => {
  it('puts a clean From header on the message, and refuses an invalid or header-injecting one', async () => {
    const { buildRaw } = await import('../src/google');
    const text = (raw: string) => Buffer.from(raw, 'base64url').toString('utf8');
    expect(text(buildRaw({ to: 'a@b.co', from: 'abhishek.yadav@vobiz.ai', fromName: 'Abhishek <x>\r\nBcc: z@z.co', subject: 's', body: 'b' }))).toMatch(/^From: "Abhishek xBcc zz.co" <abhishek.yadav@vobiz.ai>\r\nTo: a@b.co/);
    expect(text(buildRaw({ to: 'a@b.co', subject: 's', body: 'b' }))).not.toMatch(/From:/);
    expect(() => buildRaw({ to: 'a@b.co', from: 'x@y.co\r\nBcc: z@z.co', subject: 's', body: 'b' })).toThrow();
  });
});
