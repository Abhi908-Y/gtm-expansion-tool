import { type Crm, REGIONS, levelDate } from '@/crm/model';
import { makeXlsx } from '../xlsx';
import { type Account, type Row, buildRows } from './rows';

export const TRACKER_HEAD = ['Company name', 'Person name', 'Email', 'LinkedIn', 'Company type', 'Level 1 connect done', 'Level 1 connect date', 'Level 2 connect done', 'Level 2 connect date', 'Level 3 connect done', 'Level 3 connect date'];

/** One line per company and person: who we reach out to, and for each level whether it is done (Yes or No) and the date it was done (blank when not). */
export function trackerRow(r: Row, crm: Crm): string[] {
  const l = r.lead;
  const lv = (n: 1 | 2 | 3) => (l ? levelDate(l, crm.sequences, n) : '');
  const [d1, d2, d3] = [lv(1), lv(2), lv(3)];
  return [r.company, l?.name ?? '', l?.email ?? '', l?.linkedin ?? '', r.kind === 'partner' ? 'Partner company' : 'Customer company', d1 ? 'Yes' : 'No', d1, d2 ? 'Yes' : 'No', d2, d3 ? 'Yes' : 'No', d3];
}

const order = (a: Row, b: Row) => (a.kind === b.kind ? 0 : a.kind === 'partner' ? -1 : 1) || a.company.localeCompare(b.company) || (a.lead?.name ?? '').localeCompare(b.lead?.name ?? '');

/** The whole outreach list as an Excel file: a sheet per region, and one with everything. */
export function trackerFile(crm: Crm, accounts: Account[]) {
  const sheet = (name: string, rows: Row[]) => ({ name, rows: [TRACKER_HEAD, ...[...rows].sort(order).map((r) => trackerRow(r, crm))] as unknown[][] });
  const sheets = [...REGIONS.map((region) => sheet(region, buildRows(accounts, crm, region))), sheet('All regions', buildRows(accounts, crm))];
  return { name: `vobiz-outreach-${new Date().toLocaleDateString('en-CA')}.xlsx`, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', data: makeXlsx(sheets) as string | Uint8Array };
}
