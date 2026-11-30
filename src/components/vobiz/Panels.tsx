'use client';
import { useMemo, useState } from 'react';
import { type Kind, type Lead, KIND_LABEL, buildImport } from '@/crm/model';
import { type Known, type Prefill, crmApi } from './api';

export function ImportPanel({ known, signalFor, onClose, onDone }: { known: Known; signalFor: (company: string) => string; onClose: () => void; onDone: (m: string) => void | Promise<void> }) {
  const [kind, setKind] = useState<Kind>('partner');
  const [sector, setSector] = useState('');
  const [files, setFiles] = useState<{ name: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const built = useMemo(() => {
    if (!files.length) return null;
    const r = buildImport(files, { kind, sector: sector.trim() || undefined, known }, new Date().toISOString());
    for (const l of r.leads) l.signal = signalFor(l.company) || undefined; // the research line that explains why this company fits
    return r;
  }, [files, kind, sector, known, signalFor]);
  const by = (k: (l: Lead) => string) => built ? Object.entries(built.leads.reduce<Record<string, number>>((m, l) => ((m[k(l)] = (m[k(l)] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]) : [];
  const go = async () => {
    if (!built) return;
    setBusy(true);
    setErr('');
    try {
      let added = 0;
      let updated = 0;
      for (let i = 0; i < built.leads.length; i += 300) {
        const r = await crmApi('import', { leads: built.leads.slice(i, i + 300) });
        added += r.added;
        updated += r.updated;
      }
      await onDone(`Imported: ${added} new people, ${updated} already in the list (their progress was kept).`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Import people">
      <div className="crm-box">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17 }}>Import people from Apollo</h2><button className="btn sm ghost" onClick={onClose} aria-label="Close">✕</button></div>
        <p className="muted small">In Apollo, export your contacts as CSV. Add the partner list too if you have one: it gives each company its type. Files are read in your browser; only the people are saved to your workspace. People already in the list keep their progress.</p>
        <label className="small muted">Apollo files (.csv)<input type="file" accept=".csv,text/csv" multiple onChange={async (e) => setFiles(await Promise.all([...(e.target.files ?? [])].map(async (f) => ({ name: f.name, text: await f.text() }))))} /></label>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <label className="small muted">These people are<select value={kind} onChange={(e) => setKind(e.target.value as Kind)}><option value="partner">{KIND_LABEL.partner}</option><option value="enterprise">{KIND_LABEL.enterprise}</option></select></label>
          <label className="small muted">Sector, if the files do not say<input value={sector} onChange={(e) => setSector(e.target.value)} placeholder="e.g. BFSI" /></label>
        </div>
        {built && (
          <div className="note info small">
            <b>{built.leads.length} people found.</b> {built.files.join(' · ')}
            <div>By region: {by((l) => l.region).map(([k, n]) => `${k} ${n}`).join(', ') || '–'}</div>
            <div>With a verified email: {built.leads.filter((l) => l.emailStatus === 'Verified').length} · with LinkedIn: {built.leads.filter((l) => l.linkedin).length}</div>
            {built.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
          </div>
        )}
        {err && <div className="note bad small">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !built?.leads.length} onClick={go}>{busy ? 'Importing…' : `Import ${built?.leads.length ?? 0} people`}</button></div>
      </div>
    </div>
  );
}

export function AddPanel({ prefill, onClose, onDone }: { prefill: Prefill | null; onClose: () => void; onDone: () => void | Promise<void> }) {
  const [v, setV] = useState({ name: '', title: '', company: prefill?.company ?? '', country: prefill?.country ?? '', kind: (prefill?.kind ?? 'partner') as Kind, sector: prefill?.sector ?? '', email: '', linkedin: '', phone: '', website: prefill?.website ?? '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await crmApi('add', { lead: { ...v, region: prefill?.region } });
      await onDone();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Add a person">
      <div className="crm-box">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17 }}>Add a person</h2><button className="btn sm ghost" onClick={onClose} aria-label="Close">✕</button></div>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          {([['name', 'Full name'], ['title', 'Title'], ['company', 'Company'], ['country', 'Country'], ['sector', 'Sector'], ['email', 'Email'], ['linkedin', 'LinkedIn profile link'], ['phone', 'Phone (for WhatsApp)'], ['website', 'Company website']] as const).map(([k, label]) => <label className="small muted" key={k}>{label}<input style={{ width: '100%' }} value={v[k]} onChange={set(k)} /></label>)}
          <label className="small muted">Type<select style={{ width: '100%' }} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Kind })}><option value="partner">{KIND_LABEL.partner}</option><option value="enterprise">{KIND_LABEL.enterprise}</option></select></label>
        </div>
        {err && <div className="note bad small">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !v.name.trim() || !v.company.trim()} onClick={save}>Add</button></div>
      </div>
    </div>
  );
}

export function EditPanel({ ids, sectors, onClose, onDone }: { ids: string[]; sectors: string[]; onClose: () => void; onDone: () => void | Promise<void> }) {
  const [kind, setKind] = useState('');
  const [sector, setSector] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true);
    try {
      await crmApi('update', { ids, patch: { ...(kind ? { kind } : {}), ...(sector.trim() ? { sector: sector.trim() } : {}) } });
      await onDone();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label="Set type or sector">
      <div className="crm-box">
        <h2 style={{ fontSize: 17 }}>Set type or sector for {ids.length} people</h2>
        <label className="small muted">Type<select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Leave as is</option><option value="partner">{KIND_LABEL.partner}</option><option value="enterprise">{KIND_LABEL.enterprise}</option></select></label>
        <label className="small muted">Sector<input list="crm-sectors" value={sector} onChange={(e) => setSector(e.target.value)} placeholder="Leave empty to keep each person’s sector" /><datalist id="crm-sectors">{sectors.map((s) => <option key={s} value={s} />)}</datalist></label>
        {err && <div className="note bad small">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || (!kind && !sector.trim())} onClick={save}>Apply</button></div>
      </div>
    </div>
  );
}
