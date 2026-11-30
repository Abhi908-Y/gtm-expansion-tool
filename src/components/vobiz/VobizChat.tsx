'use client';
// The Ask AI assistant on the Vobiz page. It reads the Vobiz plan (made on first use) plus the team's research, and can propose changes you confirm.
import { useCallback, useEffect, useState } from 'react';
import AskPanel from '../plan/AskPanel';
import { call, type Run, type State } from '../shared';

const SCREEN: Record<string, string> = { product: 'Product understanding', competitors: 'Competitor intelligence', market: 'Market research', 'middle-east': 'Middle East', europe: 'Europe', 'southeast-asia': 'Southeast Asia', 'target-markets': 'Final target markets', customers: 'Customer prospecting', partners: 'Channel partnerships', channels: 'GTM channel discovery', outreach: 'Outreach and research calls', playbook: '90-day playbook', inputs: 'Mentor and expert inputs', assumptions: 'Assumptions', questions: 'Clarification questions', checklist: 'Checklist' };

export default function VobizChat() {
  const [st, setSt] = useState<State | null>(null);
  const [busy, setBusy] = useState('');
  const [screen, setScreen] = useState('Customer prospecting');
  const load = useCallback(async () => setSt(await call('/api/plans/vobiz')), []);
  useEffect(() => {
    load().catch(() => {});
    const read = () => setScreen(SCREEN[window.location.hash.slice(1)] ?? 'Customer prospecting');
    read();
    window.addEventListener('hashchange', read);
    return () => {
      window.removeEventListener('hashchange', read);
    };
  }, [load]);
  const run: Run = async (label, fn) => {
    setBusy(label);
    try {
      await fn();
      await load();
    } finally {
      setBusy('');
    }
  };
  if (!st) return null;
  // new countries need their research: that runs on the full plan page
  return <AskPanel st={st} post={(a, b = {}) => call(`/api/plans/vobiz/${a}`, b)} run={run} busy={busy} screen={screen} planId="vobiz" startResearch={() => { window.location.href = '/p/vobiz?auto=1#overview'; }} />;
}
