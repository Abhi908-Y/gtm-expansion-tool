'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Crm } from '@/crm/model';
import { allAccounts } from '../../vobiz/accounts';
import { crmApi } from './api';
import { withFound } from './rows';

/** The CRM as the Outreach page loads it, plus the full account list: for pages that only read the numbers. */
export function useCrm() {
  const [crm, setCrm] = useState<Crm | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    crmApi('load').then((r) => setCrm(r.crm)).catch((e) => setErr(e.message));
  }, []);
  const all = useMemo(() => withFound(allAccounts, crm?.found), [crm?.found]);
  return { crm, all, err };
}
