// Every target account the research has: the team's list, the names taken from the project notes, and what the tool found and verified itself.
import type { Account } from '../components/vobiz/rows';
import accountsData from '../../data/vobiz/accounts.json';
import curated from '../../data/vobiz/curated-accounts.json';
import toolAccountsData from '../../data/vobiz/tool-accounts.json';

const toolAccounts = ((toolAccountsData.accounts ?? []) as any[]).map((r) => ({
  region: r.region, kind: r.kind, sector: r.sector, industry: r.sector, company: r.company, country: r.country, profile: r.what, website: r.website,
  signal: `Why it may fit (the tool’s inference, not from the source): ${r.signal ?? r.what}`, strength: 'medium' as const, strengthLabel: 'Tool-found', source: 'tool', sourceUrl: r.sourceUrl, quote: r.quote,
}));
export const allAccounts = [...(accountsData.accounts as any[]), ...(curated.accounts as any[]), ...toolAccounts] as Account[];
export const gaps = accountsData.gaps;
