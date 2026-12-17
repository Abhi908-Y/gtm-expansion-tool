import type { Metadata } from 'next';
import { view } from '@/actions';
import HubShell from '@/components/vobiz/HubShell';
import { CompetitorPanel, PlaybookPanel, RegionPanel } from '@/components/vobiz/ToolPanel';
import PartnerShortlist from '@/components/vobiz/PartnerShortlist';
import CompetitorPricing from '@/components/vobiz/CompetitorPricing';
import Scorecard from '@/components/vobiz/Scorecard';
import Events from '@/components/vobiz/Events';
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
  // the pricing benchmark sits inside Competitor intelligence, just before the key takeaways
  const [compTop, compEnd] = html['competitors'].split('<h2>Key takeaways</h2>');
  const compCls = `hb-content hb-view ${meta['competitors'] ? `hb-${meta['competitors']}` : ''}`;
  nodes['competitors'] = (
    <>
      <div className={compCls} dangerouslySetInnerHTML={{ __html: compTop }} />
      <CompetitorPricing />
      <div className={compCls} dangerouslySetInnerHTML={{ __html: `<h2>Key takeaways</h2>${compEnd}` }} />
      <CompetitorPanel st={st} />
    </>
  );
  // the partner shortlist sits inside Channel partnerships, just before its "Still to do"
  const [partTop, partEnd] = html['partners'].split('<h2>Still to do</h2>');
  const partCls = `hb-content hb-view ${meta['partners'] ? `hb-${meta['partners']}` : ''}`;
  nodes['partners'] = (
    <>
      <div className={partCls} dangerouslySetInnerHTML={{ __html: partTop }} />
      <PartnerShortlist />
      <div className={partCls} dangerouslySetInnerHTML={{ __html: `<h2>Still to do</h2>${partEnd}` }} />
    </>
  );
  nodes['playbook'] = <Page id="playbook"><PlaybookPanel st={st} /></Page>;
  nodes['customers'] = <VobizCustomers />;
  nodes['scorecard'] = <Scorecard />;
  nodes['events'] = <Events />;
  return (
    <>
      <HubShell nodes={nodes} checklist={checklist as any} />
      <VobizChat />
    </>
  );
}
