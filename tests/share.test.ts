import { describe, expect, it, vi } from 'vitest';

let cookie: string | undefined;
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (cookie ? { value: cookie } : undefined), set: () => {} }) }));
const { crmWorkspace } = await import('../src/web');
const { crmAct } = await import('../src/crm/actions');

const owner = 'a'.repeat(32), other = 'b'.repeat(32);
const before = Date.parse('2026-12-14T12:00:00+05:30'), after = Date.parse('2026-12-16T00:00:01+05:30');

describe('shared view-only CRM', () => {
  it('is off until the owner turns it on', async () => {
    await crmAct(owner, 'publicView', { op: 'off' });
    cookie = other;
    expect(await crmWorkspace(before)).toEqual({ ws: other, viewOnly: false });
  });
  it('shows the owner CRM view-only to everyone else, and full to the owner', async () => {
    await crmAct(owner, 'publicView', {});
    cookie = undefined;
    expect(await crmWorkspace(before)).toEqual({ ws: owner, viewOnly: true });
    cookie = other;
    expect(await crmWorkspace(before)).toEqual({ ws: owner, viewOnly: true });
    cookie = owner;
    expect(await crmWorkspace(before)).toEqual({ ws: owner, viewOnly: false });
  });
  it('cannot be taken over by another workspace while on', async () => {
    await expect(crmAct(other, 'publicView', {})).rejects.toThrow('already shared');
  });
  it('ends by itself after Tuesday, and the owner can end it sooner', async () => {
    cookie = other;
    expect(await crmWorkspace(after)).toEqual({ ws: other, viewOnly: false });
    await crmAct(owner, 'publicView', { op: 'off' });
    expect(await crmWorkspace(before)).toEqual({ ws: other, viewOnly: false });
  });
});
