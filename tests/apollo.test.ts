import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickPeople, reveal, searchCompanies, searchPeople } from '../src/vobiz/apollo';

const calls: string[] = [];
beforeEach(() => {
  process.env.APOLLO_API_KEY = 'test-key';
  calls.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.APOLLO_API_KEY;
});
const reply = (body: unknown, status = 200) => vi.stubGlobal('fetch', async (u: string) => (calls.push(u), new Response(JSON.stringify(body), { status })));

describe('Apollo', () => {
  it('searches people at a domain with our titles, in the form Apollo expects', async () => {
    reply({ people: [{ id: 'p1', first_name: 'Alex', title: 'COO', has_email: true }, { id: 'p2', title: 'No name' }] });
    const r = await searchPeople('wiz.ai', 'partner');
    expect(r).toEqual([{ id: 'p1', firstName: 'Alex', title: 'COO', hasEmail: true }]);
    expect(calls[0]).toContain('mixed_people/api_search');
    expect(decodeURIComponent(calls[0])).toContain('q_organization_domains_list[]=wiz.ai');
    expect(decodeURIComponent(calls[0].replaceAll('+', ' '))).toContain('person_titles[]=Chief Operating Officer');
  });
  it('searches companies in a country by keyword', async () => {
    reply({ organizations: [{ name: 'Vocalbeats', website_url: 'http://www.vocalbeats.com' }, { name: 'No site' }] });
    const r = await searchCompanies('Singapore', ['voice ai']);
    expect(r.map((o) => o.name)).toEqual(['Vocalbeats']);
    expect(r[0].country).toBe('Singapore');
  });
  it('gets a person’s email only when asked, and says what Apollo says about it', async () => {
    reply({ person: { first_name: 'Alex', last_name: 'Song', title: 'COO', email: 'alex@wiz.example', email_status: 'verified', linkedin_url: 'http://www.linkedin.com/in/x', organization: { name: 'WIZ.AI' } } });
    expect(await reveal('p1')).toMatchObject({ name: 'Alex Song', email: 'alex@wiz.example', emailStatus: 'Verified', company: 'WIZ.AI' });
  });
  it('explains a rejected key and a rate limit', async () => {
    reply({}, 403);
    await expect(searchPeople('a.com', 'partner')).rejects.toThrow(/did not accept the key/);
    reply({}, 429);
    await expect(searchPeople('a.com', 'partner')).rejects.toThrow(/too many requests/);
  });
  it('does nothing without a key', async () => {
    delete process.env.APOLLO_API_KEY;
    await expect(searchPeople('a.com', 'partner')).rejects.toThrow(/not connected/);
  });
});

describe('pickPeople', () => {
  it('takes different jobs before a second founder, and people with an email first', () => {
    const p = (title: string, hasEmail = true) => ({ title, hasEmail });
    const got = pickPeople([p('Co-founder'), p('Founder & CEO'), p('CTO'), p('Head of Product'), p('Head of Partnerships'), p('VP Product', false)], 4).map((x) => x.title);
    expect(got).toEqual(['Co-founder', 'CTO', 'Head of Product', 'Head of Partnerships']);
  });
});
