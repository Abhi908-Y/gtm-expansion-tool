// Grows data/vobiz/tool-accounts.json with more verified accounts: the same web recheck the app runs, over every country and group of the chosen regions.
//   npx tsx scripts/grow-vobiz-accounts.ts [--regions="Southeast Asia,Europe"] [--groups=voice-ai,ccaas,bfsi] [--workers=4]
// Writes the file after every finished check, so a partial run is still usable. A company is kept only when the same rules as the app pass
// (its website opens, its name is on it, a fetched page backs the claim with a quote, and a second check agrees).
import { readFileSync, writeFileSync } from 'node:fs';
import { defaultCrm, type Found } from '../src/crm/model';
import { discoverStep } from '../src/vobiz/discover';
import { COUNTRIES, GROUPS } from '../src/vobiz/groups';

process.loadEnvFile('.env');
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const regions = (arg('regions') ?? Object.keys(COUNTRIES).join(',')).split(',').map((s) => s.trim());
const groupIds = (arg('groups') ?? GROUPS.filter((g) => g.quick).map((g) => g.id).join(',')).split(',');
const workers = Number(arg('workers') ?? 4);

const FILE = 'data/vobiz/tool-accounts.json';
const file = JSON.parse(readFileSync(FILE, 'utf8')) as { accounts: any[]; dropped?: unknown[]; notes?: string[]; counts?: Record<string, number>; generatedAt?: string };
const crm = defaultCrm();
crm.found = [];
const steps = regions.flatMap((region) => (COUNTRIES[region] ?? []).flatMap((country) => groupIds.map((group) => ({ region, country, group }))));
console.log(`${steps.length} checks, ${workers} at a time`);

let done = 0;
let added = 0;
let lock: Promise<void> = Promise.resolve();
const queue = [...steps];
await Promise.all(
  Array.from({ length: workers }, async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      try {
        const r = await discoverStep(crm, s.region, s.country, s.group);
        // one writer at a time; each result goes into the list the next check uses to avoid repeats
        lock = lock.then(() => {
          const have = new Set(crm.found!.map((f) => f.id));
          const fresh = r.found.filter((f: Found) => !have.has(f.id));
          crm.found!.push(...fresh);
          for (const f of fresh) file.accounts.push({ company: f.company, country: f.country, website: f.website, sector: f.sector, what: f.what ?? '', signal: f.signal ?? '', sourceUrl: f.sourceUrl ?? '', quote: f.quote ?? '', region: f.region, kind: f.kind, checkedAt: f.foundAt.slice(0, 10) });
          added += fresh.length;
          file.generatedAt = new Date().toISOString();
          writeFileSync(FILE, JSON.stringify(file, null, 1));
        });
        await lock;
        console.log(`[${++done}/${steps.length}] ${s.region} / ${s.country} / ${s.group}: +${r.found.length} (checked ${r.checked}, known ${r.known}) total new ${added}`);
      } catch (e) {
        console.warn(`[${++done}/${steps.length}] ${s.region} / ${s.country} / ${s.group}: failed: ${e instanceof Error ? e.message.slice(0, 140) : e}`);
      }
    }
  }),
);
console.log(`DONE: ${added} new verified accounts`);
