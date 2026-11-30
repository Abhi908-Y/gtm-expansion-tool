'use client';
// Customer prospecting for the Vobiz plan: the outreach table (regions, partner and customer categories, signals, levels, replies), the company window, the recheck and the Excel file.
import accountsData from '../../../data/vobiz/accounts.json';
import curated from '../../../data/vobiz/curated-accounts.json';
import partnerTypes from '../../../data/vobiz/partner-types.json';
import toolAccountsData from '../../../data/vobiz/tool-accounts.json';
import Outreach from './Outreach';
import type { Account } from './rows';
import './crm.css';

// Accounts the tool found and verified itself (a quote from a fetched page), labelled as the tool's.
const toolAccounts = (toolAccountsData.accounts as any[]).map((r) => ({
  region: r.region, kind: r.kind, sector: r.sector, industry: r.sector, company: r.company, country: r.country, profile: r.what, website: r.website,
  signal: `Why it may fit (the tool’s inference, not from the source): ${r.signal ?? r.what}`, strength: 'medium' as const, strengthLabel: 'Tool-found', source: 'tool', sourceUrl: r.sourceUrl, quote: r.quote,
}));
const accounts = [...(accountsData.accounts as any[]), ...(curated.accounts as any[]), ...toolAccounts] as Account[];
const known = Object.fromEntries(Object.entries(partnerTypes).map(([k, v]) => [k, { sector: v.type, country: v.country }]));

export default function VobizCustomers() {
  return <Outreach accounts={accounts} known={known} />;
}
