import Shell from '@/components/plan/Shell';
import { vobizExtras } from '@/components/vobiz/Research';
import { VOBIZ_ID } from '@/store';

export const dynamic = 'force-dynamic';

export default async function Plan({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  return <Shell id={id} extra={id === VOBIZ_ID ? vobizExtras() : undefined} />;
}
