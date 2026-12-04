'use client';
// Keeps a server-rendered page current: re-reads it every few seconds while the tab is open and visible.
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function Live({ every = 5000 }: { every?: number }) {
  const router = useRouter();
  const [at, setAt] = useState('');
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') { router.refresh(); setAt(new Date().toLocaleTimeString('en-GB')); } };
    const t = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [router, every]);
  return <span className="pill good" title="This page re-reads the latest data every few seconds">● Live{at ? ` · checked ${at}` : ''}</span>;
}
