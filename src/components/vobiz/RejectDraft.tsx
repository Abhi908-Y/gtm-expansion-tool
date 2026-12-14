'use client';
import { useState } from 'react';
import { REJECT_REASONS } from '@/crm/model';
import { crmApi } from './api';

/** Reject one draft and say why. The reasons are kept in the CRM so drafts can be improved from them; nothing is sent. */
export default function RejectDraft({ leadId, step, subject, body, onSaved, onCancel }: { leadId: string; step: string; subject: string; body: string; onSaved: () => void | Promise<void>; onCancel: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (r: string) => setPicked((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await crmApi('reject', { id: leadId, step, subject, body, reasons: picked, note: text });
      await onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="note info small" role="group" aria-label="Reject this draft" style={{ marginTop: 10 }}>
      <b>Why is this draft not working?</b>
      <div className="row" style={{ gap: 14, flexWrap: 'wrap', margin: '8px 0' }}>
        {REJECT_REASONS.map((r) => <label key={r} className="row small" style={{ gap: 6 }}><input type="checkbox" checked={picked.includes(r)} onChange={() => toggle(r)} />{r}</label>)}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} placeholder="One line on what to change (optional)" style={{ width: '100%' }} />
      {err && <div className="note bad small" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
        <button className="btn sm ghost" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="btn sm primary" disabled={busy || (!picked.length && !text.trim())} onClick={save}>{busy ? 'Saving…' : 'Save rejection'}</button>
      </div>
    </div>
  );
}
