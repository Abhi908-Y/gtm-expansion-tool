'use client';
import { useEffect, useMemo, useState } from 'react';
import { COPY_WARNING, type Crm, PASS_MARK, RUNNING, dueDate, levelOf, render, scoreDraft } from '@/crm/model';
import { type Gmail, type Prefill, crmApi } from './api';
import RejectDraft from './RejectDraft';
import type { Row } from './rows';

type Person = { id: string; firstName: string; title: string; hasEmail: boolean };
const fmt = (iso: string) => (iso ? new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Props = {
  row: Row; crm: Crm; gmail: Gmail | null; apollo: boolean; signalFor: (company: string) => string;
  onClose: () => void; reload: () => Promise<void>;
  openEmail: (id: string, step?: string) => void; openLinkedIn: (id: string, step?: string) => void; addPerson: (p: Prefill) => void;
};

/** One company's window: why they fit, who we reach, what has been done, their reply, and the next email with its rubric. */
export default function CompanyWindow({ row, crm, gmail, apollo, signalFor, onClose, reload, openLinkedIn, addPerson }: Props) {
  const l = row.lead;
  const steps = l ? crm.sequences[l.kind] : crm.sequences[row.kind];
  const emailSteps = steps.filter((s) => s.channel === 'email');
  const [stepId, setStepId] = useState(() => (l ? (emailSteps.find((s) => !l.done[s.id]) ?? emailSteps[0])?.id : emailSteps[0]?.id) ?? '');
  const step = emailSteps.find((s) => s.id === stepId);
  const template = useMemo(() => (l && step ? { subject: render(step.subject ?? '', l, crm.settings).text, body: render(`${step.body}\n\n${crm.settings.signature}`, l, crm.settings).text } : { subject: '', body: '' }), [l, step, crm.settings]);
  const saved = l && step ? l.drafts?.[step.id] : undefined;
  const [subject, setSubject] = useState(saved?.subject ?? template.subject);
  const [body, setBody] = useState(saved?.body ?? template.body);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);

  // a different step or a changed person starts from that step's saved text or its template
  useEffect(() => {
    setSubject(saved?.subject ?? template.subject);
    setBody(saved?.body ?? template.body);
    setConfirm(false);
    setNote('');
  }, [stepId, l?.id, saved?.body, saved?.subject, template.subject, template.body]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const rubric = l ? scoreDraft({ subject, body }, l, crm.settings.approved === true) : null;
  const changed = !!l && (subject !== template.subject || body !== template.body);
  const ok = rubric ? rubric.score >= PASS_MARK && !rubric.blocked : false;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setErr('');
    setNote('');
    try {
      await fn();
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const save = () => crmApi('saveDraft', { id: l!.id, step: stepId, subject: changed ? subject : '', body: changed ? body : '' });
  const send = (mode: 'send' | 'draft' | 'test') =>
    run(mode, async () => {
      await save();
      const r = await crmApi('send', { ids: [l!.id], step: stepId, mode, confirm: mode === 'send', allowUnverified: l!.emailStatus !== 'Verified' });
      const x = r.results[0];
      setNote(`${x.status === 'failed' || x.status === 'skipped' ? 'Not sent: ' : ''}${x.note}`);
      setConfirm(false);
    });

  const threads = l ? [...new Set(Object.values(l.done).map((d) => d.thread).filter(Boolean))] : [];
  const sigs = row.signals;

  return (
    <div className="scrim-win" role="dialog" aria-modal="true" aria-label={`${row.company} window`}>
      <button className="scrim-close" aria-label="Close window" onClick={onClose} />
      <div className="win">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="row"><h2 className="h1" style={{ fontSize: 24 }}>{row.company}</h2><span className={`pill ${row.kind === 'partner' ? 'info' : 'good'}`}>{row.kind === 'partner' ? 'Partner channel' : 'Customer channel'}</span>{row.isNew && <span className="pill good">New</span>}{l?.reply && <span className="pill good">Replied</span>}{l?.bounced && <span className="pill bad">Bounced</span>}</div>
            <div className="sub">{row.country || '–'} · {row.sector || 'Sector to set'}{row.website ? <> · <a href={/^https?:/.test(row.website) ? row.website : `https://${row.website}`} target="_blank" rel="noopener noreferrer">website ↗</a></> : null}</div>
          </div>
          <button className="btn sm" onClick={onClose}>Close ✕</button>
        </div>

        <div className="sec">
          <h3>Signals: why they fit</h3>
          {sigs.length ? sigs.map((s, i) => <span className="sig" key={i}>{s.href ? <a href={s.href} target="_blank" rel="noopener noreferrer">{s.text}</a> : s.text}</span>) : <div className="sub">No signal on file for this company.</div>}
          <div className="sub" style={{ marginTop: 6 }}>{row.strengthLabel}{row.source === 'found-web' ? ' · the company’s own page was fetched and the quote checked' : ''}</div>
        </div>

        <div className="sec">
          <h3>Contact</h3>
          {l ? (
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div><b>{l.name}</b> <span className="sub">· {l.title}</span>
                <div className="sub">{l.email ?? 'No email'} {l.email && <span className={`pill ${l.emailStatus === 'Verified' ? 'good' : 'warn'}`}>{l.emailStatus || 'Unverified'}</span>}</div>
                {l.linkedin && <div className="sub"><a href={l.linkedin.startsWith('http') ? l.linkedin : `https://${l.linkedin}`} target="_blank" rel="noopener noreferrer">LinkedIn profile ↗</a></div>}</div>
              <div className="row">
                {!l.startedAt && RUNNING.includes(l.stage) && <button className="btn sm" onClick={() => run('start', async () => void (await crmApi('start', { ids: [l.id] })))}>Start sequence</button>}
                <button className="btn sm" onClick={() => addPerson({ kind: row.kind, region: row.region, sector: row.sector, company: row.company, country: row.country, website: row.website })}>Add another person</button>
              </div>
            </div>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              <div className="sub">Nobody is on the list for this company yet.</div>
              <div className="row">
                <button className="btn sm" onClick={() => addPerson({ kind: row.kind, region: row.region, sector: row.sector, company: row.company, country: row.country, website: row.website })}>Add a person</button>
                {apollo && row.website && <button className="btn sm primary" disabled={!!busy} onClick={() => run('find', async () => setPeople((await crmApi('apolloPeople', { website: row.website, kind: row.kind })).people))}>Find contacts in Apollo (free)</button>}
                {!apollo && <span className="sub">Add your Apollo key to find people automatically.</span>}
              </div>
              {people && (people.length ? (
                <ul className="tl">
                  {people.map((p) => (
                    <li key={p.id} style={{ gridTemplateColumns: '1fr auto' }}>
                      <div><b>{p.firstName}</b> <span className="sub">· {p.title || 'title not shown'}</span><div className="sub">{p.hasEmail ? 'Apollo has an email for this person' : 'No email known'}</div></div>
                      <button className="btn sm" disabled={!!busy} onClick={() => run('add', async () => { await crmApi('apolloAdd', { apolloId: p.id, company: row.company, country: row.country, kind: row.kind, region: row.region, sector: row.sector, website: row.website, signal: signalFor(row.company) }); setPeople(null); })}>Add with email (uses Apollo credits)</button>
                    </li>
                  ))}
                </ul>
              ) : <div className="sub">Apollo found nobody with the titles we sell to.</div>)}
            </div>
          )}
        </div>

        {l && (
          <div className="sec">
            <h3>What has been done</h3>
            <ul className="tl">
              {steps.map((s) => {
                const d = l.done[s.id];
                const due = l.startedAt ? dueDate(l, s) : '';
                return (
                  <li key={s.id}>
                    <span className={`tick ${d ? 'done' : due && due <= new Date().toLocaleDateString('en-CA') ? 'next' : ''}`}>{d ? '✓' : ''}</span>
                    <div><b>Level {levelOf(s)} · {s.title}</b><div className="sub">{d ? `${d.how === 'sent' ? 'Sent from the CRM' : d.how === 'draft' ? 'Saved as a Gmail draft' : 'Marked done by you'}${d.thread ? '' : ''}` : due ? `Due ${fmt(due)}` : 'Not started'}</div></div>
                    <span className="sub">{d ? fmt(d.at.slice(0, 10)) : s.channel === 'linkedin' ? <button className="btn sm" onClick={() => openLinkedIn(l.id, s.id)}>Send LinkedIn</button> : <button className="btn sm" onClick={() => setStepId(s.id)}>Open draft</button>}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {l?.reply && (
          <div className="reply">
            <div className="row" style={{ justifyContent: 'space-between' }}><b>Reply received</b><span className="sub">Read from your Gmail · {when(l.reply.at)}</span></div>
            <p style={{ marginTop: 6 }}>“{l.reply.snippet}”</p>
            <div className="row" style={{ marginTop: 10 }}>
              {threads[0] && <a className="btn sm" href={`https://mail.google.com/mail/u/0/#all/${threads[0]}`} target="_blank" rel="noopener noreferrer">Open in Gmail ↗</a>}
              <button className="btn sm" disabled={!!busy} onClick={() => run('meet', async () => void (await crmApi('update', { ids: [l.id], patch: { stage: 'meeting' } })))}>Mark meeting set</button>
              <button className="btn sm" disabled={!!busy} onClick={() => run('stop', async () => void (await crmApi('update', { ids: [l.id], patch: { stage: 'lost' } })))}>Not interested</button>
            </div>
          </div>
        )}
        {l && !l.reply && l.stage !== 'new' && <div className="row"><button className="btn sm" disabled={!!busy} onClick={() => run('rep', async () => void (await crmApi('update', { ids: [l.id], patch: { stage: 'replied' } })))}>Mark as replied</button><span className="sub">Normally this fills in by itself from Gmail.</span></div>}

        {l && step && rubric && (
          <div className="sec">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>Draft email</h3>
              <select aria-label="Which email" value={stepId} onChange={(e) => setStepId(e.target.value)}>{emailSteps.map((s) => <option key={s.id} value={s.id}>Level {levelOf(s)} · {s.title}{l.done[s.id] ? ' (done)' : ''}</option>)}</select>
            </div>
            <div className="sub" style={{ margin: '6px 0' }}>Written from this company’s signal and Vobiz’s approved facts. Edit it, then save it to Gmail drafts or send it.</div>
            <label className="small muted">Subject<input style={{ width: '100%' }} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
            <label className="small muted" style={{ display: 'block', marginTop: 8 }}>Email<textarea rows={11} value={body} onChange={(e) => setBody(e.target.value)} style={{ width: '100%' }} /></label>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', margin: '10px 0 4px' }}>
              <div><div className="sub">Draft score against the rubric</div><div className="score" style={{ color: ok ? undefined : 'var(--warn)' }}>{rubric.score} <span className="sub" style={{ fontSize: 14, fontWeight: 500 }}>/ 100 · pass mark {PASS_MARK}</span></div></div>
              {rubric.blocked ? <span className="pill warn">To send: {rubric.blocked}</span> : <span className="pill good">Ready to send</span>}
            </div>
            <ul className="rub">
              {rubric.items.map((c) => <li key={c.id}><span className={c.got >= c.pts ? 'ok' : 'no'}>{c.got >= c.pts ? '✓' : '✕'}</span><span>{c.text}<div className="sub">{c.note}</div></span><span className="sub">{c.got} / {c.pts}</span></li>)}
            </ul>
            <label className="row small" style={{ gap: 8, margin: '10px 0 4px', alignItems: 'flex-start' }}>
              <input type="checkbox" checked={crm.settings.approved === true} onChange={() => run('ok', async () => void (await crmApi('settings', { ...crm.settings, approved: crm.settings.approved !== true })))} />
              <span>Vobiz has approved the wording that names customers, quotes the calls-a-day figure or offers the whitepaper. <span className="faint">{COPY_WARNING}</span></span>
            </label>
            {err && <div className="note bad small" role="alert">{err}</div>}
            {note && <div className="note info small" role="status">{note}</div>}
            {!gmail?.connected && <div className="note warn small">Connect Gmail in Templates and Gmail to send or save drafts.</div>}
            {rejecting && <RejectDraft key={stepId} leadId={l.id} step={stepId} subject={subject} body={body} onCancel={() => setRejecting(false)} onSaved={async () => { setRejecting(false); setNote('Rejection saved. The draft was not sent.'); await reload(); }} />}
            <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
              <button className="btn sm ghost" disabled={!!busy || rejecting} onClick={() => setRejecting(true)}>Reject draft</button>
              {changed && <button className="btn sm ghost" onClick={() => { setSubject(template.subject); setBody(template.body); }}>Reset to template</button>}
              <button className="btn sm" disabled={!!busy || !changed} onClick={() => run('save', async () => void (await save()))}>Save edits</button>
              <button className="btn sm" disabled={!!busy || !gmail?.connected} onClick={() => send('test')}>Send me a test</button>
              <button className="btn sm" disabled={!!busy || !gmail?.connected || !l.email} onClick={() => send('draft')}>Save to Gmail drafts</button>
              {confirm ? (
                <><button className="btn sm primary" disabled={!!busy} onClick={() => send('send')}>Yes, send to {l.email}</button><button className="btn sm ghost" onClick={() => setConfirm(false)}>Cancel</button></>
              ) : (
                <button className="btn sm primary" disabled={!!busy || !gmail?.connected || !l.email || !!rubric.blocked || !!l.done[stepId]} title={rubric.blocked ? `Locked: ${rubric.blocked}` : ''} onClick={() => setConfirm(true)}>{l.done[stepId] ? 'Already sent' : 'Send now'}</button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
