// Server side of the outreach CRM. One document per workspace; every action loads it, changes it and saves it.
// Nothing is sent without the visitor's explicit confirmation, and a lead is never emailed twice for the same step.
import { randomBytes } from 'node:crypto';
import { getDoc, putDoc } from '../db';
import { Bad } from '../errors';
import { SHARE_UNTIL } from '../web';
import { accessFor, buildRaw, createDraft, disconnect, getThread, gmailStatus, profileEmail, sendRaw, threadsWithMailSince, validEmail } from '../google';
import { apolloOn, askAssistant, findDomain, pickPeople, reveal, searchCompanies, searchPeople } from '../vobiz/apollo';
import { discoverStep, domainFromUrl, knownSet, qualifyAll } from '../vobiz/discover';
import { geminiConfigured, geminiJson } from '../research/gemini';
import { draftFor } from './personalise';
import { REJECT_REASONS } from './model';
import { APOLLO_SEARCH, COUNTRIES, GROUPS } from '../vobiz/groups';
import { type Crm, type Found, type Kind, type Lead, type LogEntry, type Settings, type Step, RUNNING, STAGES, DEFAULT_SETTINGS, defaultCrm, emptyLead, leadId, render, scoreDraft, skipReason, unknownTokens } from './model';

const KEY = 'vobiz-crm';
export const DAILY_CAP = 400; // Gmail allows about 500 a day on a free account; stay clear of it
const MAX_LEADS = 5000;
const today = () => new Date().toISOString().slice(0, 10);
const str = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const opt = (v: unknown, n: number) => str(v, n) || undefined;
const isKind = (k: unknown): k is Kind => k === 'partner' || k === 'enterprise';
const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x)))].slice(0, 1000);

async function load(ws: string): Promise<Crm> {
  const base = defaultCrm();
  const d = await getDoc<Crm>(ws, KEY);
  return d ? { ...base, ...d, settings: { ...base.settings, ...d.settings }, sequences: { ...base.sequences, ...d.sequences } } : base;
}
export const loadCrm = load; // the Ask AI chat reads the same document
const save = (ws: string, c: Crm) => putDoc(ws, KEY, c);
const note = (l: Lead, channel: LogEntry['channel'], text: string) => (l.log.push({ at: new Date().toISOString(), channel, text }), l.log.length > 200 && l.log.splice(0, l.log.length - 200));

/** Everything that comes from the browser is checked again: a lead is rebuilt from known fields only. */
function cleanLead(r: any, now: string): Lead | null {
  const company = str(r?.company, 120);
  const name = str(r?.name, 120);
  if (!company || !name) return null;
  const email = str(r?.email, 200).toLowerCase();
  const linkedin = str(r?.linkedin, 300);
  return emptyLead(
    {
      kind: isKind(r.kind) ? r.kind : 'partner', company, name, firstName: str(r.firstName, 60) || name.split(/\s+/)[0],
      country: str(r.country, 60), region: opt(r.region, 40), sector: str(r.sector, 80),
      website: opt(r.website, 200), title: opt(r.title, 150),
      email: validEmail(email) ? email : undefined, emailStatus: opt(r.emailStatus, 30),
      linkedin: /^https?:\/\/([a-z0-9-]+\.)?linkedin\.com\//i.test(linkedin) ? linkedin : undefined,
      phone: opt(r.phone, 40), tier: opt(r.tier, 10), signal: opt(r.signal, 300),
    } as Partial<Lead> & { company: string; name: string },
    now,
  );
}

const pick = (c: Crm, wanted: string[]) => {
  const set = new Set(wanted);
  return c.leads.filter((l) => set.has(l.id));
};

export async function crmAct(ws: string, action: string, b: any) {
  const c = await load(ws);
  const now = new Date().toISOString();
  const status = () => gmailStatus(ws);

  switch (action) {
    case 'load':
      return { ok: true, crm: c, gmail: await status(), apollo: apolloOn() };

    case 'import': {
      const rows = (Array.isArray(b.leads) ? b.leads : []).slice(0, 2000);
      const byId = new Map(c.leads.map((l) => [l.id, l]));
      let added = 0;
      let updated = 0;
      for (const r of rows) {
        const n = cleanLead(r, now);
        if (!n) continue;
        const have = byId.get(n.id);
        if (have) {
          // keep everything that has happened; refresh the contact facts
          Object.assign(have, { title: n.title ?? have.title, email: n.email ?? have.email, emailStatus: n.emailStatus ?? have.emailStatus, linkedin: n.linkedin ?? have.linkedin, phone: n.phone ?? have.phone, website: n.website ?? have.website, sector: have.sector || n.sector, tier: n.tier ?? have.tier, signal: have.signal ?? n.signal });
          updated++;
        } else if (c.leads.length < MAX_LEADS) {
          c.leads.push(n);
          byId.set(n.id, n);
          added++;
        }
      }
      await save(ws, c);
      return { ok: true, added, updated, total: c.leads.length };
    }

    case 'add': {
      const n = cleanLead(b.lead, now);
      if (!n) throw new Bad('A person needs a name and a company.');
      if (c.leads.some((l) => l.id === n.id)) throw new Bad('That person is already in the list.');
      c.leads.push(n);
      await save(ws, c);
      return { ok: true, id: n.id };
    }

    case 'update': {
      const patch = b.patch ?? {};
      const hit = pick(c, ids(b.ids));
      for (const l of hit) {
        if (STAGES.some((s) => s.id === patch.stage) && patch.stage !== l.stage) {
          note(l, 'status', `Stage: ${STAGES.find((s) => s.id === l.stage)?.label} → ${STAGES.find((s) => s.id === patch.stage)?.label}`);
          l.stage = patch.stage;
          if (patch.stage === 'replied' && !l.reply) l.reply = { at: now, snippet: 'Marked as replied by you' };
        }
        if (typeof patch.signal === 'string') l.signal = opt(patch.signal, 300);
        if (typeof patch.sector === 'string') l.sector = str(patch.sector, 80);
        if (isKind(patch.kind)) l.kind = patch.kind;
        if (typeof patch.notes === 'string') l.notes = str(patch.notes, 2000);
        if (typeof patch.followUp === 'string') l.followUp = /^\d{4}-\d\d-\d\d$/.test(patch.followUp) ? patch.followUp : undefined;
        if (typeof patch.phone === 'string') l.phone = opt(patch.phone, 40);
      }
      await save(ws, c);
      return { ok: true, changed: hit.length };
    }

    case 'start': {
      const date = /^\d{4}-\d\d-\d\d$/.test(b.date) ? b.date : today();
      let n = 0;
      for (const l of pick(c, ids(b.ids))) if (RUNNING.includes(l.stage) && (!l.startedAt || b.restart === true)) ((l.startedAt = date), note(l, 'status', `Sequence started (day 1 = ${date})`), n++);
      await save(ws, c);
      return { ok: true, started: n };
    }

    case 'done': {
      // a step done by hand (a LinkedIn message, or an email sent outside the app)
      const hit = pick(c, ids(b.ids));
      let n = 0;
      for (const l of hit) {
        const step = c.sequences[l.kind].find((s) => s.id === b.step);
        if (!step || l.done[step.id]) continue;
        l.done[step.id] = { at: now, how: 'manual' };
        l.startedAt ??= today();
        if (l.stage === 'new') l.stage = 'contacted';
        note(l, step.channel, `${step.title}: marked as done`);
        n++;
      }
      await save(ws, c);
      return { ok: true, changed: n };
    }

    case 'undo': {
      for (const l of pick(c, ids(b.ids))) if (l.done[String(b.step)]) (delete l.done[String(b.step)], note(l, 'status', `Step ${String(b.step)} reopened`));
      await save(ws, c);
      return { ok: true };
    }

    case 'log': {
      const channel = b.channel === 'whatsapp' ? 'whatsapp' : 'note';
      const text = str(b.text, 500);
      if (!text) throw new Bad('Write what happened first.');
      const hit = pick(c, ids(b.ids));
      for (const l of hit) {
        note(l, channel, text);
        if (channel === 'whatsapp' && l.stage === 'new') l.stage = 'contacted';
      }
      await save(ws, c);
      return { ok: true, changed: hit.length };
    }

    case 'remove': {
      const gone = new Set(ids(b.ids));
      c.leads = c.leads.filter((l) => !gone.has(l.id));
      await save(ws, c);
      return { ok: true, total: c.leads.length };
    }

    case 'sequence': {
      if (!isKind(b.kind)) throw new Bad('Unknown list');
      const steps: Step[] = (Array.isArray(b.steps) ? b.steps : []).slice(0, 10).map((s: any, i: number) => ({
        id: /^[a-z0-9-]{2,20}$/.test(String(s.id)) ? String(s.id) : `step-${i + 1}`,
        day: Math.min(60, Math.max(1, Math.round(Number(s.day) || 1))),
        channel: s.channel === 'linkedin' ? 'linkedin' : 'email',
        title: str(s.title, 60) || `Step ${i + 1}`,
        subject: s.channel === 'linkedin' ? undefined : str(s.subject, 150),
        body: str(s.body, 3000),
      }));
      if (!steps.length || steps.some((s) => !s.body)) throw new Bad('Every step needs a message.');
      if (new Set(steps.map((s) => s.id)).size !== steps.length) throw new Bad('Two steps share an id.');
      const bad = steps.flatMap((s) => unknownTokens(`${s.subject ?? ''} ${s.body}`));
      if (bad.length) throw new Bad(`Unknown field: {${bad[0]}}. Use {First Name}, {Company}, {Sector}, {Country}, {Region}, {Title} or {Sender Name}.`);
      c.sequences[b.kind as Kind] = steps.sort((x, y) => x.day - y.day);
      await save(ws, c);
      return { ok: true };
    }

    case 'settings': {
      const s: Settings = { senderName: str(b.senderName, 80).replace(/[\r\n]/g, ' '), cc: str(b.cc, 200), from: str(b.from, 200).trim(), signature: str(b.signature, 800) || DEFAULT_SETTINGS.signature, whatsapp: str(b.whatsapp, 800) || DEFAULT_SETTINGS.whatsapp, approved: b.approved === true };
      if (s.cc && !validEmail(s.cc)) throw new Bad('The CC address is not a valid email.');
      if (s.from && !validEmail(s.from)) throw new Bad('The send-from address is not a valid email.');
      c.settings = s;
      await save(ws, c);
      return { ok: true };
    }

    case 'disconnect':
      await disconnect(ws);
      return { ok: true };

    case 'send':
      return send(ws, c, b);

    case 'saveDraft': {
      // the user's edits to one person's email or LinkedIn text for one step; an empty body goes back to the template
      const l = pick(c, ids([b.id]))[0];
      if (!l) throw new Bad('Person not found', 404);
      const step = String(b.step ?? '');
      if (!c.sequences[l.kind].some((s) => s.id === step)) throw new Bad('No such step');
      const body = String(b.body ?? '').slice(0, 4000);
      if (!body.trim()) delete l.drafts?.[step];
      else (l.drafts ??= {})[step] = { subject: str(b.subject, 200), body };
      await save(ws, c);
      return { ok: true };
    }

    case 'liReplies': {
      // LinkedIn replies cannot be read by the tool, so the owner keeps this count by hand
      const n = Math.floor(Number(b.count));
      if (!Number.isFinite(n) || n < 0 || n > 10000) throw new Bad('Enter a whole number from 0 to 10,000.');
      c.linkedinReplies = n;
      await save(ws, c);
      return { ok: true, count: n };
    }

    case 'reject': {
      // a rejected draft with the reasons, kept so the drafts can be improved from them; nothing is sent and the person is not changed
      const l = pick(c, ids([b.id]))[0];
      if (!l) throw new Bad('Person not found', 404);
      const step = c.sequences[l.kind].find((s) => s.id === String(b.step ?? ''));
      if (!step) throw new Bad('No such step');
      const reasons: string[] = [...new Set<string>((Array.isArray(b.reasons) ? (b.reasons as unknown[]) : []).map((x) => String(x)))].filter((r) => (REJECT_REASONS as readonly string[]).includes(r));
      const why = str(b.note, 500);
      if (!reasons.length && !why) throw new Bad('Pick a reason or write one line on what is wrong.');
      const subject = str(b.subject, 200);
      const body = String(b.body ?? '').slice(0, 4000);
      const score = step.channel === 'email' ? scoreDraft({ subject, body }, l, c.settings.approved === true).score : undefined;
      (c.rejections ??= []).push({ id: randomBytes(4).toString('hex'), leadId: l.id, company: l.company, person: l.name, kind: l.kind, region: l.region, step: step.id, channel: step.channel, subject, body, score, reasons, note: why, at: new Date().toISOString() });
      if (c.rejections.length > 1000) c.rejections.splice(0, c.rejections.length - 1000);
      note(l, 'note', `Draft rejected (${step.title}): ${[...reasons, why].filter(Boolean).join('; ')}`.slice(0, 500));
      await save(ws, c);
      return { ok: true, count: c.rejections.length };
    }

    case 'draftBatch': {
      // Writes each person's first email from their company's signals (a few people per request; the browser or a script loops). Edits the person made are kept.
      const bad = geminiConfigured();
      if (bad) throw new Bad(bad, 503);
      const list = pick(c, ids(b.ids).slice(0, 8));
      const results: { id: string; name: string; status: 'drafted' | 'skipped'; note: string }[] = [];
      await Promise.all(
        list.map(async (l) => {
          const r = { id: l.id, name: l.name, status: 'skipped' as 'drafted' | 'skipped', note: '' };
          results.push(r);
          const step = c.sequences[l.kind].find((s) => s.id === 'email-1');
          if (!step) return void (r.note = 'No first email step');
          // each of email 1, the LinkedIn note and the LinkedIn message is written only when that step exists, can be sent to this person, is not done, and has no draft of theirs yet
          const want = (id: string, can: unknown) => !!can && c.sequences[l.kind].some((s) => s.id === id) && !l.done[id] && (!l.drafts?.[id] || b.overwrite === true);
          const wEmail = want('email-1', l.email);
          const wConnect = want('li-connect', l.linkedin);
          const wMessage = want('li-message', l.linkedin);
          if (!wEmail && !wConnect && !wMessage) return void (r.note = !l.email && !l.linkedin ? 'No email address or LinkedIn link' : 'Already sent or already has drafts');
          try {
            const d = await draftFor(c, l, step, c.settings);
            if (!d.ok) return void (r.note = d.why);
            const put = (id: string, subject: string, body: string) => void ((l.drafts ??= {})[id] = { subject, body });
            if (wEmail) put(step.id, d.subject, d.body);
            if (wConnect && d.connect) put('li-connect', '', d.connect);
            if (wMessage) put('li-message', '', d.message);
            r.status = 'drafted';
          } catch (e) {
            r.note = e instanceof Error ? e.message.slice(0, 120) : 'Could not write it';
          }
        }),
      );
      if (results.some((r) => r.status === 'drafted')) await save(ws, c);
      return { ok: true, drafted: results.filter((r) => r.status === 'drafted').length, results };
    }

    case 'sync':
      return syncReplies(ws, c);

    case 'recheck': {
      // One country and one kind of company per request, from one source; the browser runs the plan and shows progress.
      //   web: the web, every company checked against its own page (slow)
      //   apollo: Apollo's company search, then the same page check
      //   ai: Apollo's AI assistant, then the same page check
      const region = String(b.region ?? '');
      const country = String(b.country ?? '');
      const group = String(b.group ?? '');
      const g = GROUPS.find((x) => x.id === group);
      if (!g || !(COUNTRIES[region] ?? []).includes(country)) throw new Bad('Unknown check');
      const mode = b.mode === 'apollo' || b.mode === 'ai' ? (b.mode as 'apollo' | 'ai') : 'web';
      let r: { found: Found[]; checked: number; dropped: number; known: number };
      if (mode === 'web') r = await discoverStep(c, region, country, group);
      else {
        const k = knownSet(c);
        let cands: { company: string; country: string; website: string; about?: string }[] = [];
        if (mode === 'apollo') {
          const sea = APOLLO_SEARCH[group];
          cands = (await searchCompanies(country, sea.keywords, { perPage: 100, employees: sea.employees })).map((o) => ({ company: o.name, country: o.country || country, website: o.website, about: o.about || o.industry }));
        } else {
          const text = await askAssistant(`List 12 companies headquartered in ${country} that are ${g.desc}. For each give the company name, its website and one line on what it does.`); // no "skip what we have" list: it made the assistant check each name and run past the time limit; qualifyAll drops known ones
          const parsed = (await geminiJson(`From the text below, list the companies it names. Return {"companies":[{"company":"","website":"","about":""}]}. Use ONLY what the text says. "website" must be written in the text (add https:// if missing); use "" if it is not. Do not add companies.\n\nTEXT:\n${text.slice(0, 12000)}`)) as { companies?: { company?: unknown; website?: unknown; about?: unknown }[] };
          cands = (parsed.companies ?? []).slice(0, 20).map((x) => ({ company: str(x.company, 120), country, website: /^https?:\/\//i.test(str(x.website, 200)) ? str(x.website, 200) : str(x.website, 200) ? 'https://' + str(x.website, 200) : '', about: str(x.about, 240) }));
        }
        // the candidates are only names until a page we fetched backs them
        const q = await qualifyAll(cands, region, group, k, mode === 'ai' ? 'apollo-ai' : 'apollo', mode === 'ai' ? 15 : 25);
        r = { found: q.found, checked: Math.min(cands.length, mode === 'ai' ? 15 : 25), dropped: q.dropped, known: q.known };
      }
      // nothing is saved here: the browser runs several checks at once and then adds the results one request at a time
      const have = new Set((c.found ?? []).map((f) => f.id));
      const fresh: Found[] = r.found.filter((f) => !have.has(f.id) && !(c.dismissed ?? []).includes(f.id));
      return { ok: true, found: fresh, checked: r.checked, dropped: r.dropped, known: r.known };
    }

    case 'apolloContacts': {
      // For each company: find the people we sell to (free), then get the email of up to "per" of them (uses Apollo credits).
      // Several companies per request, saved once. The browser asks the user to allow this before it starts.
      if (!apolloOn()) throw new Bad('Apollo is not connected on this site yet.', 503);
      const per = Math.min(Math.max(Number(b.per) || 2, 1), 4);
      const list = (Array.isArray(b.companies) ? b.companies : []).slice(0, 6) as any[];
      const results: { company: string; added: number; note: string }[] = [];
      const fresh: Lead[] = [];
      let credits = 0;
      let limited = false;
      await Promise.all(
        list.map(async (x) => {
          const company = str(x?.company, 120);
          const out = { company, added: 0, note: '' };
          results.push(out);
          try {
            let domain = domainFromUrl(str(x?.website, 300));
            if (!domain && company) {
              credits++;
              domain = await findDomain(company);
            }
            if (!domain) return void (out.note = 'No website found for this company');
            const kind = isKind(x?.kind) ? x.kind : 'partner';
            const people = pickPeople(await searchPeople(domain, kind), per);
            if (!people.length) return void (out.note = 'Apollo has nobody with the titles we sell to');
            for (const p of people) {
              credits++;
              const v = await reveal(p.id);
              const n = cleanLead({ ...v, company: company || v.company, country: str(x?.country, 60) || v.country, kind, region: x?.region, sector: x?.sector, website: domain, signal: x?.signal }, now);
              if (n && !c.leads.some((l) => l.id === n.id) && !fresh.some((l) => l.id === n.id)) (fresh.push(n), out.added++);
            }
            if (!out.added) out.note = 'Already in the list';
          } catch (e) {
            out.note = e instanceof Error ? e.message.slice(0, 120) : 'Apollo failed';
            if (/too many requests/i.test(out.note)) limited = true;
          }
        }),
      );
      for (const l of fresh) if (c.leads.length < MAX_LEADS) c.leads.push(l);
      if (fresh.length) await save(ws, c);
      return { ok: true, added: fresh.length, credits, results, limited };
    }

    case 'share': {
      // a read-only link for showing progress: it carries no emails, phone numbers or LinkedIn links
      if (c.shareToken) await putDoc('_shares', c.shareToken, { off: true });
      if (b.op === 'off') c.shareToken = undefined;
      else {
        c.shareToken = randomBytes(18).toString('hex');
        await putDoc('_shares', c.shareToken, { ws });
      }
      await save(ws, c);
      return { ok: true, token: c.shareToken ?? null };
    }

    case 'publicView': {
      // show this CRM, view-only, to everyone who opens the tool (see crmWorkspace); while it is on, only this workspace can change it
      const cur = (await getDoc<{ ws?: string }>('_public', 'crm'))?.ws;
      if (cur && cur !== ws && Date.now() < SHARE_UNTIL) throw new Bad('Another CRM is already shared.', 403);
      await putDoc('_public', 'crm', b.op === 'off' ? {} : { ws });
      return { ok: true, on: b.op !== 'off' };
    }

    case 'foundAdd': {
      const url = (v: unknown) => (/^https?:\/\//i.test(String(v ?? '')) ? str(v, 300) : '');
      const have = new Set((c.found ?? []).map((f) => f.id));
      let added = 0;
      for (const r of (Array.isArray(b.found) ? b.found : []).slice(0, 60)) {
        const company = str(r?.company, 120);
        const website = url(r?.website);
        const id = str(r?.id, 40);
        if (!company || !website || !id || have.has(id) || (c.dismissed ?? []).includes(id) || !isKind(r.kind)) continue;
        (c.found ??= []).push({ id, region: str(r.region, 40), kind: r.kind, sector: str(r.sector, 80), company, country: str(r.country, 60), website, what: opt(r.what, 400), signal: opt(r.signal, 400), sourceUrl: url(r.sourceUrl) || undefined, quote: opt(r.quote, 400), foundAt: now, via: r.via === 'apollo' ? 'apollo' : 'web' });
        have.add(id);
        added++;
      }
      if (typeof b.region === 'string' && b.region) (c.lastCheck ??= {})[b.region.slice(0, 40)] = now;
      await save(ws, c);
      return { ok: true, added };
    }

    case 'foundSeen': {
      const set = new Set(ids(b.ids));
      for (const f of c.found ?? []) if (set.has(f.id) || b.all === true) f.seen = true;
      await save(ws, c);
      return { ok: true };
    }

    case 'foundDismiss': {
      const set = new Set(ids(b.ids));
      c.dismissed = [...new Set([...(c.dismissed ?? []), ...set])].slice(-2000);
      c.found = (c.found ?? []).filter((f) => !set.has(f.id));
      await save(ws, c);
      return { ok: true };
    }

    case 'apolloPeople': {
      // people at one company with the titles we sell to (no credits)
      const domain = String(b.website ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
      if (!domain) throw new Bad('This company has no website to search with.');
      return { ok: true, people: await searchPeople(domain, isKind(b.kind) ? b.kind : 'partner') };
    }

    case 'apolloAdd': {
      // gets the person's email from Apollo (uses credits) and adds them to the list
      const p = await reveal(String(b.apolloId ?? ''));
      const n = cleanLead({ ...p, company: str(b.company, 120) || p.company, country: str(b.country, 60) || p.country, kind: b.kind, region: b.region, sector: b.sector, website: b.website, signal: b.signal, linkedin: p.linkedin }, now);
      if (!n) throw new Bad('Could not add that person.');
      if (c.leads.some((l) => l.id === n.id)) throw new Bad('That person is already in the list.');
      c.leads.push(n);
      await save(ws, c);
      return { ok: true, id: n.id, emailStatus: p.emailStatus };
    }

    default:
      throw new Bad('Unknown action', 404);
  }
}

/** Email one step to many people. `mode`: send (real), draft (Gmail drafts) or test (one email to your own address). */
async function send(ws: string, c: Crm, b: any) {
  const mode = b.mode === 'send' || b.mode === 'draft' || b.mode === 'test' ? (b.mode as 'send' | 'draft' | 'test') : null;
  if (!mode) throw new Bad('Unknown mode');
  const { senderName, cc } = c.settings;
  if (mode !== 'draft' && !senderName.trim()) throw new Bad('Enter your name in Settings first: it goes in the sign-off.');
  if (mode === 'send' && b.confirm !== true) throw new Bad('Confirm the send first.');
  const leads = pick(c, ids(b.ids).slice(0, 40));
  if (!leads.length) throw new Bad('Tick at least one person.');
  const stepId = String(b.step ?? '');
  const sentToday = c.leads.reduce((n, l) => n + Object.values(l.done).filter((d) => d.how === 'sent' && d.at.slice(0, 10) === today()).length, 0);
  if (mode === 'send' && sentToday + leads.length > DAILY_CAP) throw new Bad(`That would pass the daily limit of ${DAILY_CAP} emails (${sentToday} already sent today). Send fewer, or wait until tomorrow.`);

  const at = await accessFor(ws);
  // the address saved when Gmail was connected; if that read failed then, ask Google again and show its reason
  let own = (await gmailStatus(ws)).email;
  if (mode === 'test' && !validEmail(own)) own = await profileEmail(at).catch((e: Error) => { throw new Bad(`Gmail would not give your address: ${e.message}`, 502); });
  if (mode === 'test' && !validEmail(own)) throw new Bad('Could not read your Gmail address. Connect Gmail again.');
  // a test goes to you, or (b.to) to the CC person saved in Settings, e.g. the teammate who checks the format; never to anyone else
  const target = mode === 'test' && validEmail(cc) && String(b.to ?? '').toLowerCase() === cc.toLowerCase() ? cc : own;

  const results: { id: string; name: string; status: 'sent' | 'draft' | 'test' | 'skipped' | 'failed'; note: string }[] = [];
  for (const l of mode === 'test' ? leads.slice(0, 1) : leads) {
    const r = { id: l.id, name: l.name, status: 'skipped' as (typeof results)[number]['status'], note: '' };
    results.push(r);
    const step = c.sequences[l.kind].find((s) => s.id === stepId);
    const why = skipReason(l, step, c.settings, { allowUnverified: b.allowUnverified === true, test: mode === 'test' });
    if (why || !step) r.note = why || 'This list has no such step';
    else {
      const edited = l.drafts?.[step.id]; // the person's own edit of this email, if any
      const subject = edited ? { text: edited.subject, missing: [] as string[] } : render(step.subject ?? '', l, c.settings);
      const text = edited ? { text: edited.body, missing: [] as string[] } : render(step.body + '\n\n' + c.settings.signature, l, c.settings);
      const rub = scoreDraft({ subject: subject.text, body: text.text }, l, c.settings.approved === true);
      if (mode === 'send' && rub.blocked) r.note = 'Blocked by the draft rubric: ' + rub.blocked;
      else try {
        const raw = buildRaw({ to: mode === 'test' ? target : l.email!, cc: mode === 'send' ? cc || null : null, from: c.settings.from || null, fromName: senderName, subject: (mode === 'test' && target === own ? '[TEST] ' : '') + subject.text, body: text.text });
        if (mode === 'draft') await createDraft(at, raw);
        const sent = mode === 'draft' ? null : await sendRaw(at, raw);
        r.status = mode === 'test' ? 'test' : mode === 'draft' ? 'draft' : 'sent';
        r.note = mode === 'test' ? `Sent to ${target}` : mode === 'draft' ? 'Draft created in Gmail' : 'Sent';
        if (mode !== 'test') {
          l.done[step.id] = { at: new Date().toISOString(), how: mode === 'send' ? 'sent' : 'draft', ref: sent?.id, thread: sent?.thread };
          l.startedAt ??= today();
          if (mode === 'send' && l.stage === 'new') l.stage = 'contacted';
          note(l, 'email', `${step.title}: ${mode === 'send' ? 'sent' : 'saved as a Gmail draft'} to ${l.email} ("${subject.text}")`);
          await save(ws, c); // saved after every email, so a timeout can never cause a double send
        }
      } catch (e) {
        r.status = 'failed';
        r.note = e instanceof Error ? e.message.slice(0, 200) : 'Gmail failed';
      }
      if (mode === 'send') await new Promise((ok) => setTimeout(ok, 500)); // send slowly: bursts look like spam
    }
  }
  return { ok: true, results, sentToday: sentToday + results.filter((r) => r.status === 'sent').length };
}

/** Reads the Gmail threads of emails this tool sent, and records who answered. It looks at those threads only, never at the rest of the mailbox. */
async function syncReplies(ws: string, c: Crm) {
  const at = await accessFor(ws);
  // an empty address would make every message count as ours, so no reply or bounce would ever be found: ask Google when it was not saved
  let busy = false;
  const own = ((await gmailStatus(ws)).email || (await profileEmail(at).catch((e: Error) => ((busy = /quota|rate limit|too many/i.test(e.message)), '')))).toLowerCase();
  if (!own && busy) throw new Bad('Gmail’s per-minute limit was reached. Replies are checked again in 5 minutes.', 429);
  if (!own) throw new Bad('Could not read your Gmail address, so replies cannot be told apart from your own mail. Disconnect and connect Gmail again.', 502);
  const lastSent = (l: Lead) => Math.max(...Object.values(l.done).filter((d) => d.thread).map((d) => Date.parse(d.at)));
  // newest sends first: they are the ones likely to have an answer; 400 threads is about 30 seconds of checking
  const waiting = c.leads.filter((l) => !l.reply && !l.bounced && ['new', 'contacted'].includes(l.stage) && Object.values(l.done).some((d) => d.thread)).sort((a, b) => lastSent(b) - lastSent(a)).slice(0, 400);
  let replied = 0;
  let bounced = 0;
  let failed = 0;
  let why = '';
  let limited = false;
  // one search finds the threads that got any mail from someone else; only those are opened (a day's margin for time zones)
  const first = Math.min(...waiting.flatMap((l) => Object.values(l.done).filter((d) => d.thread).map((d) => Date.parse(d.at))));
  let active = new Set<string>();
  if (waiting.length) {
    try {
      active = await threadsWithMailSince(at, Math.floor(first / 1000) - 86400);
    } catch (e) {
      if (e instanceof Bad || !/quota|rate limit|too many/i.test(String((e as Error).message))) throw e;
      return { ok: true, checked: 0, replied, bounced, failed: waiting.length, why: String((e as Error).message), limited: true };
    }
  }
  const has = (l: Lead) => Object.values(l.done).some((d) => d.thread && active.has(d.thread));
  const queue = waiting.filter(has);
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let l = queue.shift(); l; l = queue.shift()) {
        const threads = [...new Set(Object.values(l.done).map((d) => d.thread).filter(Boolean))] as string[];
        for (const t of threads) {
          if (!active.has(t)) continue;
          const sentAt = Math.min(...Object.values(l.done).filter((d) => d.thread === t).map((d) => Date.parse(d.at)));
          // one thread Gmail will not return (deleted, or a moment of rate limiting) must not stop the check of all the others
          const msgs = await getThread(at, t).catch((e: unknown) => {
            if (e instanceof Bad) throw e; // a missing permission applies to every thread
            failed++;
            why ||= String((e as Error).message ?? e);
            // Gmail's per-minute limit: asking for the rest now only extends it, so stop and let the next check (5 minutes later) carry on
            if (/quota|rate limit|too many/i.test(why)) (queue.length = 0), (limited = true);
            return null;
          });
          if (!msgs) continue;
          const other = msgs.find((m) => {
            const from = (m.payload?.headers?.find((h) => h.name.toLowerCase() === 'from')?.value ?? '').toLowerCase();
            const subject = m.payload?.headers?.find((h) => h.name.toLowerCase() === 'subject')?.value ?? '';
            const auto = /^(automatic reply|auto-?reply|out of office|autosvar|abwesenheit)|out of office|undeliverable/i.test(subject) && !/mailer-daemon|postmaster/.test(from); // an out-of-office note is not an answer
            return from && !from.includes(own) && !auto && Number(m.internalDate ?? 0) > sentAt;
          });
          if (!other) continue;
          const from = (other.payload?.headers?.find((h) => h.name.toLowerCase() === 'from')?.value ?? '').toLowerCase();
          const when = new Date(Number(other.internalDate)).toISOString();
          if (/mailer-daemon|postmaster/.test(from)) {
            l.bounced = true;
            note(l, 'email', 'The email bounced (Gmail reported a delivery failure)');
            bounced++;
          } else {
            l.reply = { at: when, snippet: String(other.snippet ?? '').slice(0, 280) };
            if (RUNNING.includes(l.stage)) l.stage = 'replied';
            note(l, 'email', `Reply received: ${l.reply.snippet.slice(0, 120)}`);
            replied++;
          }
          break;
        }
      }
    }),
  );
  if (replied || bounced) await save(ws, c);
  return { ok: true, checked: waiting.length, replied, bounced, failed, why, limited };
}

/** The CRM behind a share link, or null when the link is wrong or was turned off. */
export async function sharedCrm(token: string): Promise<Crm | null> {
  if (!/^[a-f0-9]{36}$/.test(token)) return null;
  const m = await getDoc<{ ws?: string }>('_shares', token);
  if (!m?.ws) return null;
  const crm = await load(m.ws);
  return crm.shareToken === token ? crm : null;
}

export { leadId };
