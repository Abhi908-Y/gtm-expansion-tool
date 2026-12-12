import { crmAct } from '@/crm/actions';
import { Bad } from '@/errors';
import { VIEW_ONLY_OK, crmWorkspace, handle } from '@/web';

export const maxDuration = 300; // sending 40 emails, one every half second, plus Gmail's own time

export const POST = (req: Request, ctx: { params: Promise<{ action: string }> }) =>
  handle(async () => {
    const { action } = await ctx.params;
    const text = await req.text();
    if (text.length > 4_000_000) throw new Bad('Request too large', 413);
    let body: unknown = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      throw new Bad('Invalid request');
    }
    const { ws, viewOnly } = await crmWorkspace();
    if (viewOnly && !VIEW_ONLY_OK.includes(action)) throw new Bad('This is a view-only link. Only the owner can send email or change the CRM.', 403);
    const r = await crmAct(ws, action, body);
    return viewOnly ? { ...(r as object), viewOnly: true } : r; // the page shows a view-only banner
  });
