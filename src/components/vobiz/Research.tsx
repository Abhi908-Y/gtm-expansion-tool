// The team's hand-written Vobiz research, laid out as cards on the tool's own tabs. Rendered on the server; the Shell shows it beside the tool's research.
import type { ReactNode } from 'react';
import sections from '../../../data/vobiz/sections.json';
import './hub.css';

const html = sections.html as Record<string, string>;
const Doc = ({ id }: { id: string }) => <div className="hb-content" dangerouslySetInnerHTML={{ __html: html[id] }} />;

function Card({ title, ids, open = false, hint }: { title: string; ids: string[]; open?: boolean; hint?: string }) {
  return (
    <details className="card research" open={open}>
      <summary><span>{title}</span>{hint && <span className="faint small">{hint}</span>}</summary>
      <div className="research-body">{ids.map((id) => <Doc key={id} id={id} />)}</div>
    </details>
  );
}
const Stack = ({ children }: { children: ReactNode }) => <div className="stack" style={{ gap: 12 }}>{children}</div>;

/** What shows on each tab of the Vobiz plan, next to the tool's own research. */
export function vobizExtras(): Record<string, ReactNode> {
  return {
    overview: (
      <Stack>
        <Card title="Company overview" ids={["about"]} open />
        <Card title="Company snapshot, what it sells, who buys, key insights" ids={['product-overview']} open />
        <Card title="Mentor and expert inputs" ids={['inputs']} />
        <Card title="Assumptions" ids={['assumptions']} />
        <Card title="Open questions" ids={['questions']} />
      </Stack>
    ),
    company: (
      <Stack>
        <Card title="Business model, pricing and international presence" ids={['product-company']} open />
      </Stack>
    ),
    countries: (
      <Stack>
        <Card title="Final target markets" ids={['target-markets']} open hint="Priority 1 and 2 across all three regions" />
        <Card title="How countries were screened and scored" ids={['market']} />
        <Card title="Middle East" ids={['middle-east']} hint="14 countries" />
        <Card title="Europe" ids={['europe']} hint="19 countries" />
        <Card title="Southeast Asia" ids={['southeast-asia']} hint="10 countries" />
      </Stack>
    ),
    competitors: (
      <Stack>
        <Card title="Competitor intelligence" ids={['competitors']} open />
      </Stack>
    ),
    partners: (
      <Stack>
        <Card title="Channel partnerships" ids={['partners']} open />
        <Card title="GTM channel discovery" ids={['channels']} open />
      </Stack>
    ),
    outreach: (
      <Stack>
        <Card title="Outreach and research calls" ids={['outreach']} open />
      </Stack>
    ),
    strategy: (
      <Stack>
        <Card title="90-day playbook" ids={['playbook']} open />
      </Stack>
    ),
  };
}
