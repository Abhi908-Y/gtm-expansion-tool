// What a recheck looks for, per region. Pure data, shared by the browser (to plan and show progress) and the server (to run it).
import type { Kind } from '../crm/model';

export const COUNTRIES: Record<string, string[]> = {
  'Southeast Asia': ['Singapore', 'Indonesia', 'Philippines', 'Malaysia', 'Vietnam', 'Thailand'],
  'Middle East': ['United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Turkey', 'Israel'],
  Europe: ['United Kingdom', 'Netherlands', 'Germany', 'Spain', 'Sweden', 'France'],
};

export type Group = { id: string; kind: Kind; label: string; desc: string; allowed: string[]; quick: boolean };
export const GROUPS: Group[] = [
  { id: 'voice-ai', kind: 'partner', label: 'Voice AI builders', quick: true, allowed: ['Voice AI agent builder', 'Conversational AI adding voice', 'AI agency / CX integrator'], desc: 'voice AI agent builders / AI voice-bot platforms / AI agencies and CX integrators that build AI voice agents for clients / conversational AI companies adding voice' },
  { id: 'ccaas', kind: 'partner', label: 'Contact-centre software and BPOs', quick: true, allowed: ['Call-centre / CCaaS software', 'Call centre / BPO', 'Dialer / telemarketing software', 'CRM / engagement with calling'], desc: 'contact-centre software (CCaaS) vendors, outbound dialer or telemarketing software, CRM or engagement platforms with calling, and call centres / BPOs that deploy AI voice agents' },
  { id: 'bfsi', kind: 'enterprise', label: 'Banks, lenders, insurers', quick: true, allowed: ['BFSI'], desc: 'banks, digital lenders, buy-now-pay-later firms and insurers' },
  { id: 'real-estate', kind: 'enterprise', label: 'Real estate', quick: true, allowed: ['Real estate'], desc: 'property developers and real-estate agencies' },
  { id: 'automotive', kind: 'enterprise', label: 'Automotive', quick: true, allowed: ['Automotive'], desc: 'car makers, car importers and dealer groups, and car-rental or leasing companies' },
  { id: 'logistics', kind: 'enterprise', label: 'Logistics and delivery', quick: false, allowed: ['Logistics'], desc: 'logistics, courier and delivery companies' },
  { id: 'healthcare', kind: 'enterprise', label: 'Healthcare', quick: false, allowed: ['Healthcare'], desc: 'hospitals and healthcare groups' },
  { id: 'retail', kind: 'enterprise', label: 'Retail and e-commerce', quick: false, allowed: ['E-commerce, retail and food'], desc: 'retailers, e-commerce and food-delivery companies' },
  { id: 'telecom', kind: 'enterprise', label: 'Telecom', quick: false, allowed: ['Telecom'], desc: 'mobile and broadband telecom operators' },
  { id: 'travel', kind: 'enterprise', label: 'Travel', quick: false, allowed: ['Travel and leisure'], desc: 'airlines, travel and tourism companies' },
  { id: 'utilities', kind: 'enterprise', label: 'Utilities', quick: false, allowed: ['Utilities, industrial and other'], desc: 'electricity, water, gas and other utilities' },
];

export type Step = { country: string; group: string; label: string };
/** The checks a recheck will run: every country in the region against each chosen group. */
export function recheckPlan(region: string, scope: 'partner' | 'enterprise' | 'both', depth: 'quick' | 'full'): Step[] {
  const groups = GROUPS.filter((g) => (scope === 'both' || g.kind === scope) && (depth === 'full' || g.quick));
  return (COUNTRIES[region] ?? []).flatMap((country) => groups.map((g) => ({ country, group: g.id, label: `${country}: ${g.label}` })));
}

/** Words to search Apollo with for each group, and the company size worth reaching. */
export const APOLLO_SEARCH: Record<string, { keywords: string[]; employees: string }> = {
  'voice-ai': { keywords: ['voice ai', 'conversational ai', 'speech recognition', 'ai voice agents'], employees: '5,2000' },
  ccaas: { keywords: ['contact center', 'call center', 'cloud telephony', 'customer experience outsourcing'], employees: '10,20000' },
  bfsi: { keywords: ['banking', 'fintech', 'consumer lending', 'insurance', 'digital payments'], employees: '100,100000' },
  'real-estate': { keywords: ['real estate development', 'property'], employees: '50,100000' },
  automotive: { keywords: ['automotive', 'car dealership', 'vehicle leasing'], employees: '50,100000' },
  logistics: { keywords: ['logistics', 'courier', 'last mile delivery'], employees: '100,100000' },
  healthcare: { keywords: ['hospital', 'healthcare provider'], employees: '100,100000' },
  retail: { keywords: ['e-commerce', 'online retail', 'food delivery'], employees: '100,100000' },
  telecom: { keywords: ['telecommunications', 'mobile operator', 'broadband'], employees: '100,100000' },
  travel: { keywords: ['airline', 'online travel agency', 'tourism'], employees: '100,100000' },
  utilities: { keywords: ['electric utility', 'water utility', 'energy provider'], employees: '100,100000' },
};
export const TARGET_PER_REGION = 200;
