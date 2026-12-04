'use client';
import { useState } from 'react';
import { crmApi } from './api';

/** Makes (or turns off) a read-only link for showing progress. Whoever has the link sees companies and stages, never contact details. */
export default function SharePanel({ token, onClose, reload }: { token?: string; onClose: () => void; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const url = token ? `${window.location.origin}/vobiz/share/${token}` : '';
  const run = async (op: 'on' | 'off') => {
    setBusy(true);
    setErr('');
    try {
      await crmApi('share', { op });
      await reload();
      setCopied(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt('Copy this link', url);
    }
  };
  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Share progress">
      <div className="crm-box">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17 }}>Share your progress</h2><button className="btn sm ghost" onClick={onClose} aria-label="Close">✕</button></div>
        <p className="muted small">A link anyone can open without signing in. It shows the funnel for each region, every company and contact (name, job title, email and LinkedIn) with their stage and the dates of levels 1 to 3, and the 90-day playbook. It never shows phone numbers, it refreshes by itself every few seconds, and it cannot change anything. It updates as you work.</p>
        {url ? (
          <>
            <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" style={{ width: '100%' }} />
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn primary" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
              <a className="btn" href={url} target="_blank" rel="noopener noreferrer">Open it ↗</a>
              <button className="btn" disabled={busy} onClick={() => run('on')}>Make a new link (the old one stops working)</button>
              <button className="btn" disabled={busy} onClick={() => run('off')}>Stop sharing</button>
            </div>
          </>
        ) : (
          <div className="row"><button className="btn primary" disabled={busy} onClick={() => run('on')}>Create the link</button></div>
        )}
        {err && <div className="note bad small" role="alert">{err}</div>}
      </div>
    </div>
  );
}
