import type { Metadata } from 'next';
import { view } from '@/actions';
import HubShell from '@/components/vobiz/HubShell';
import { CompetitorPanel, PlaybookPanel, RegionPanel } from '@/components/vobiz/ToolPanel';
import PartnerShortlist from '@/components/vobiz/PartnerShortlist';
import PricingBenchmark from '@/components/vobiz/PricingBenchmark';
import Scorecard from '@/components/vobiz/Scorecard';
import VobizChat from '@/components/vobiz/VobizChat';
import VobizCustomers from '@/components/vobiz/VobizCustomers';
import type { Project } from '@/store';
import sample from '../../../data/sample/vobiz.json';
import checklist from '../../../data/vobiz/checklist.json';
import sections from '../../../data/vobiz/sections.json';
import '@/components/vobiz/hub.css';
import '@/components/vobiz/shell.css';

export const metadata: Metadata = {
  title: 'Vobiz AI International Expansion Strategy',
  description: 'Market research, target accounts, partners and a trackable outreach plan for Vobiz.ai across Southeast Asia, the Middle East and Europe.',
};

const st = view(sample as unknown as Project);
const html = sections.html as Record<string, string>;
const meta = sections.meta as Record<string, string>;
const Page = ({ id, children }: { id: string; children?: React.ReactNode }) => (
  <>
    <div className={`hb-content hb-view ${meta[id] ? `hb-${meta[id]}` : ''}`} dangerouslySetInnerHTML={{ __html: html[id] }} />
    {children}
  </>
);

export default function VobizHub() {
  // internal notes (expert inputs, assumptions, open questions, checklist) stay in the team's own document, not on the site
  const SHOWN = ['product', 'competitors', 'market', 'middle-east', 'europe', 'southeast-asia', 'target-markets', 'partners', 'channels', 'outreach', 'playbook'];
  const nodes: Record<string, React.ReactNode> = Object.fromEntries(SHOWN.map((id) => [id, <Page key={id} id={id} />]));
  nodes['middle-east'] = <Page id="middle-east"><RegionPanel st={st} region="Middle East" /></Page>;
  nodes['europe'] = <Page id="europe"><RegionPanel st={st} region="Europe" /></Page>;
  nodes['southeast-asia'] = <Page id="southeast-asia"><RegionPanel st={st} region="Southeast Asia" /></Page>;
  nodes['competitors'] = <Page id="competitors"><CompetitorPanel st={st} /></Page>;
  nodes['playbook'] = <Page id="playbook"><PlaybookPanel st={st} /></Page>;
  nodes['customers'] = <VobizCustomers />;
  nodes['scorecard'] = <Scorecard />;
  nodes['pricing'] = <PricingBenchmark />;
  nodes['shortlist'] = <PartnerShortlist />;
  return (
    <>
      <HubShell nodes={nodes} checklist={checklist as any} />
      <VobizChat />
    </>
  );
}
