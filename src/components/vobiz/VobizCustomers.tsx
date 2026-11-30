'use client';
// Customer prospecting for the Vobiz plan: the outreach table (regions, partner and customer categories, signals, levels, replies), the company window, the recheck and the Excel file.
import partnerTypes from '../../../data/vobiz/partner-types.json';
import { allAccounts as accounts } from '../../vobiz/accounts';
import Outreach from './Outreach';
import './crm.css';

const known = Object.fromEntries(Object.entries(partnerTypes).map(([k, v]) => [k, { sector: v.type, country: v.country }]));

export default function VobizCustomers() {
  return <Outreach accounts={accounts} known={known} />;
}
