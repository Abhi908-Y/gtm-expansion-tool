import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import sample from '../data/sample/vobiz.json';
import { chatContext } from '../src/chat/context';
import { loadProject, saveProject, VOBIZ_ID, type Project } from '../src/store';

const ws = randomBytes(16).toString('hex');
afterAll(() => rmSync(`data/plans/${ws}`, { recursive: true, force: true }));

describe('the pinned Vobiz plan', () => {
  it('is made from the finished example the first time it is opened, editable, and then left alone', async () => {
    const p = await loadProject(ws, VOBIZ_ID);
    expect(p).toMatchObject({ id: 'vobiz', isVobiz: true, isSample: false, company: 'Vobiz.ai' });
    expect(p.competitors?.length).toBeGreaterThan(10);
    await saveProject(ws, { ...p, notes: [{ id: 'n1', text: 'mine', at: 'x' }] });
    expect((await loadProject(ws, VOBIZ_ID)).notes).toHaveLength(1);
  });
  it('does not invent any other plan', async () => {
    await expect(loadProject(ws, 'something-else')).rejects.toThrow(/not found/i);
  });
  it('gives the assistant the team’s research on this plan only', () => {
    const plan = sample as unknown as Project;
    const v = chatContext({ ...plan, isVobiz: true });
    expect(v).toMatch(/PROJECT RESEARCH/);
    expect(v).toMatch(/Suman Gandham/);
    expect(v).toMatch(/verified itself/);
    expect(chatContext(plan)).not.toMatch(/PROJECT RESEARCH/);
  });
});
