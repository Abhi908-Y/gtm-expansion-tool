// Public per-minute prices for outbound calls to a local / fixed-line number, read from each player's own pricing page on 13 December 2026.
// A number is US dollars per minute. A string is shown as written. A missing country is blank: the player is not there, or we did not look.
import { Fragment } from 'react';

type Cell = number | string | undefined;
type Row = { name: string; cells: Record<string, Cell>; from?: string[]; note?: string };
type Region = { name: string; countries: string[]; vobiz: Row; global: Row[]; local: Row[] };

const NA = 'Not available';
const all = (countries: string[], v: Cell): Record<string, Cell> => Object.fromEntries(countries.map((c) => [c, v]));

const ME = ['UAE', 'Saudi Arabia', 'Turkey', 'Israel', 'Qatar'];
const EU = ['Germany', 'United Kingdom', 'Netherlands', 'France', 'Sweden', 'Spain'];
const SEA = ['Singapore', 'Indonesia', 'Philippines', 'Malaysia', 'Vietnam', 'Thailand'];

// "from" lists the countries where the page says "starts at", meaning the cheapest route
const V: Row = {
  name: 'Vobiz',
  cells: { Singapore: 0.02, Malaysia: 0.045, Indonesia: 0.09, Philippines: 0.153, Vietnam: 0.103, Thailand: 0.085, 'United Kingdom': 0.0075, Netherlands: 0.011, Germany: 0.0096, France: 0.016, Spain: 0.0113, Turkey: 0.06, Israel: 0.014, 'Saudi Arabia': 'Not supported', UAE: 'Not listed', Qatar: 'Not listed', Sweden: 'Not listed' },
  from: ['Indonesia', 'Philippines', 'Vietnam', 'Thailand', 'Netherlands', 'Germany', 'France', 'Spain', 'Turkey', 'Israel'],
};
const TW: Row = {
  name: 'Twilio',
  cells: { Singapore: 0.0423, Malaysia: 0.0555, Indonesia: 0.1077, Philippines: 0.2066, Vietnam: 0.1947, Thailand: 0.1, 'United Kingdom': 0.0158, Netherlands: 0.0179, Germany: 0.0283, France: 0.0187, Sweden: 0.0187, Spain: 0.0178, Turkey: 0.0701, Israel: 0.0294, 'Saudi Arabia': 0.1738, UAE: 0.3635, Qatar: 0.3013 },
};
const PL: Row = {
  name: 'Plivo',
  cells: { Singapore: 0.034, Malaysia: 0.045, Indonesia: 0.09, Philippines: 0.3, Vietnam: 0.103, Thailand: 0.1, 'United Kingdom': 0.0075, Netherlands: 0.0145, Germany: 0.0135, France: 0.0195, Sweden: 0.015, Spain: 0.0071, Turkey: 0.053, Israel: 0.017, 'Saudi Arabia': 0.18, UAE: 0.229, Qatar: 0.271 },
  from: ['Singapore', 'Philippines', 'Vietnam', 'United Kingdom', 'Netherlands', 'Germany', 'France', 'Sweden', 'Spain', 'Turkey', 'Israel', 'Saudi Arabia', 'UAE', 'Qatar'],
};
const TX: Row = {
  name: 'Telnyx',
  cells: { Singapore: 0.02, Malaysia: 0.035, Indonesia: 0.0688, Philippines: 0.168, Vietnam: 0.123, Thailand: 0.084, 'United Kingdom': 0.0042, Netherlands: 0.01, Germany: 0.01, France: 0.0052, Sweden: 0.013, Spain: 0.0105, Turkey: 0.045, Israel: 0.0085, 'Saudi Arabia': 0.11, UAE: 0.22, Qatar: 0.4 },
};
const IB: Row = {
  name: 'Infobip',
  note: 'One blended average across all networks, mobile included, so it reads high. Not comparable with the local rates.',
  cells: { Singapore: 0.0498, Malaysia: 0.024, Indonesia: 0.0645, Philippines: 0.4065, Vietnam: 0.1078, Thailand: 0.0916, 'United Kingdom': 0.0689, Netherlands: 0.4904, Germany: 0.5717, France: 0.0443, Sweden: 0.5356, Spain: 0.7835, Turkey: 0.334, Israel: 0.37, 'Saudi Arabia': 0.2345, UAE: 0.2765, Qatar: 0.2894 },
};
const NOPUB = (c: string[]): Row[] => [
  { name: 'Vonage', cells: all(c, NA), note: 'Rates are only in the account dashboard.' },
  { name: 'Sinch', cells: all(c, NA), note: 'Rates are only in a downloadable price list.' },
];

const REGIONS: Region[] = [
  {
    name: 'Middle East', countries: ME, vobiz: V, global: [TW, PL, TX, IB, ...NOPUB(ME)],
    local: [
      { name: 'Unifonic', cells: { UAE: NA, 'Saudi Arabia': NA } },
      { name: 'CEQUENS', cells: { UAE: NA, 'Saudi Arabia': NA } },
      { name: 'e& (Etisalat)', cells: { UAE: NA } },
      { name: 'du', cells: { UAE: '15 to 18 fils per min to a landline (business plans)' } },
      { name: 'STC', cells: { 'Saudi Arabia': 'SAR 0.10 to 0.17 per min to another network’s landline (business plans)' } },
      { name: 'Mobily', cells: { 'Saudi Arabia': 'SAR 0.05 per min to a landline on another network (business)' } },
      { name: 'Zain', cells: { 'Saudi Arabia': 'SAR 0.30 per min off-net (2021 SIP sheet)' } },
      { name: 'Turkcell', cells: { Turkey: NA }, note: 'Its own page gives figures that do not match.' },
      { name: 'Türk Telekom', cells: { Turkey: '0.16 to 0.29 TL per min, local landline (home plans)' } },
      { name: 'Bezeq', cells: { Israel: '1.68 agorot per min, landline (home plans)' } },
      { name: 'Ooredoo', cells: { Qatar: NA }, note: 'A tariff exists but its currency was not confirmed.' },
      { name: 'Route Mobile', cells: { Qatar: NA } },
    ],
  },
  {
    name: 'Europe', countries: EU, vobiz: V, global: [TW, PL, TX, IB, ...NOPUB(EU)],
    local: [
      { name: 'Deutsche Telekom', cells: { Germany: '€0.024 per min, fixed (SIP trunk)' } },
      { name: 'sipgate', cells: { Germany: '€0.0084 per min, fixed (net)', 'United Kingdom': NA, Netherlands: 'From €0.019 per min', France: 'From €0.019 per min', Sweden: 'From €0.019 per min', Spain: 'From €0.019 per min' } },
      { name: 'OVHcloud', cells: { Germany: '€0.024 per min, fixed', 'United Kingdom': '€0.010 per min, fixed', Netherlands: '€0.008 per min, fixed', France: '€0.010 per min, fixed', Sweden: '€0.003 per min, fixed', Spain: '€0.005 per min, fixed' } },
      { name: 'CM.com', cells: { Germany: 'From £0.0164 per min', 'United Kingdom': 'From £0.0040 per min', Netherlands: 'From £0.0075 per min', France: 'From £0.0059 per min' } },
      { name: 'Dstny', cells: { Germany: 'SEK 3.90 per min + SEK 0.49 per call', 'United Kingdom': 'SEK 4.90 per min + SEK 0.49 per call', Netherlands: 'SEK 3.90 per min + SEK 0.49 per call', France: 'SEK 3.90 per min + SEK 0.49 per call', Spain: 'SEK 3.90 per min + SEK 0.49 per call' }, note: 'Swedish carrier price list for calls abroad.' },
      { name: 'Gamma', cells: { Germany: NA, 'United Kingdom': NA, Netherlands: NA, Spain: NA } },
      { name: 'Bird', cells: { Netherlands: NA } },
      { name: 'Aircall', cells: { 'United Kingdom': NA, France: NA } },
      { name: 'Plusnet', cells: { Germany: NA } },
    ],
  },
  {
    name: 'Southeast Asia', countries: SEA, vobiz: V, global: [TW, PL, TX, IB, ...NOPUB(SEA)],
    local: [
      { name: '8x8', cells: { Singapore: 'From $0.04 per min', Philippines: 'From $0.1853 per min, fixed', Indonesia: NA, Malaysia: NA, Vietnam: NA, Thailand: NA } },
      { name: 'Singtel', cells: { Singapore: '$0.0087 per 30 sec, business landline' } },
      { name: 'Toku', cells: { Singapore: NA } },
      { name: 'Telkomsel', cells: { Indonesia: NA }, note: 'Only an old retail tariff was found.' },
      { name: 'Indosat', cells: { Indonesia: 'Rp 175 per 15 sec, mobile to landline' } },
      { name: 'Exotel', cells: { Indonesia: NA, Philippines: NA, Malaysia: NA } },
      { name: 'Globe', cells: { Philippines: '₱7.50 per min, mobile to landline (prepaid)' } },
      { name: 'Smart', cells: { Philippines: NA } },
      { name: 'EngageLab', cells: { Philippines: NA } },
      { name: 'Maxis', cells: { Malaysia: 'RM 0.04 per min, off-net to landline (business)' } },
      { name: 'CelcomDigi', cells: { Malaysia: NA } },
      { name: 'Viettel', cells: { Vietnam: NA } },
      { name: 'VNPT', cells: { Vietnam: '200 đ per min, local landline (page dated 2018)' } },
      { name: 'CMC Telecom', cells: { Vietnam: '200 đ per min, local landline' } },
      { name: 'True', cells: { Thailand: '2 baht per min (cloud phone system)' } },
      { name: 'AIS', cells: { Thailand: '0.50 baht per 30 sec, prepaid, any network' } },
      { name: 'National Telecom', cells: { Thailand: NA } },
    ],
  },
];

const usd = (n: number) => `$${n.toFixed(4)}`;
const nums = (c: string, rows: Row[]) => rows.map((r) => r.cells[c]).filter((x): x is number => typeof x === 'number');
const main = [V, TW, PL, TX];
const muted = { opacity: 0.6, fontStyle: 'italic' as const };

function Price({ r, c, low }: { r: Row; c: string; low?: number }) {
  const v = r.cells[c];
  if (v === undefined) return null;
  if (typeof v === 'number') return <span style={v === low ? { fontWeight: 700 } : undefined}>{usd(v)}{r.from?.includes(c) ? '*' : ''}</span>;
  return <span style={v === NA || v.startsWith('Not ') ? muted : undefined}>{v}</span>;
}

function verdict(c: string) {
  const v = V.cells[c];
  if (typeof v !== 'number') return String(v ?? '');
  const n = nums(c, main), min = Math.min(...n);
  if (v === min) return n.filter((x) => x === min).length > 1 ? 'Ties for lowest' : 'Lowest';
  const who = main.filter((r) => r.cells[c] === min).map((r) => r.name).join(', ');
  return `+${Math.round((v / min - 1) * 100)}% vs ${who}`;
}

export default function CompetitorPricing() {
  const listed = REGIONS.flatMap((r) => r.countries).filter((c) => typeof V.cells[c] === 'number');
  const below = listed.map((c) => 1 - (V.cells[c] as number) / (TW.cells[c] as number));
  const lowest = listed.filter((c) => (V.cells[c] as number) <= Math.min(...nums(c, main))).length;
  const rest = listed.filter((c) => (V.cells[c] as number) > Math.min(...nums(c, main)));
  const who = (n: string) => rest.filter((c) => TX.cells[c] === Math.min(...nums(c, main)) && n === 'Telnyx' || PL.cells[c] === Math.min(...nums(c, main)) && TX.cells[c] !== PL.cells[c] && n === 'Plivo').length;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <div className="hb-content hb-view">
      <h2>Pricing benchmark</h2>
      <p className="hb-lead">What each player charges for an outbound call to a local number, as published on its own pricing page. Global players are in US dollars per minute. The lowest price in a row is in bold.</p>

      <h3>All regions: Vobiz next to the global players</h3>
      <div className="hb-table-wrap">
        <table>
          <thead>
            <tr><th>Country</th>{[V, TW, PL, TX, IB].map((r) => <th key={r.name} style={{ textAlign: 'right' }}>{r.name}</th>)}<th>Vobiz against the lowest</th></tr>
          </thead>
          <tbody>
            {REGIONS.map((g) => (
              <Fragment key={g.name}>
                <tr><td colSpan={7} style={{ background: 'rgba(128,128,128,.1)' }}><b>{g.name}</b></td></tr>
                {g.countries.map((c) => {
                  const low = Math.min(...nums(c, main));
                  return (
                    <tr key={c}>
                      <td>{c}</td>
                      {[V, TW, PL, TX, IB].map((r) => <td key={r.name} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><Price r={r} c={c} low={r === IB ? undefined : low} /></td>)}
                      <td>{verdict(c)}</td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="hb-panel">
        <strong>What it shows</strong>
        <ul>
          <li>Vobiz is below Twilio in all {listed.length} countries where it publishes a rate, by {pct(Math.min(...below))} to {pct(Math.max(...below))}.</li>
          <li>Vobiz is the lowest or tied for lowest of the four in {lowest} of those {listed.length}. In the other {rest.length}, a rival is cheaper: Telnyx in {who('Telnyx')} and Plivo in {who('Plivo')}. Price alone will not win a customer who already uses Telnyx. The pitch has to rest on reliability, number quality and local numbers.</li>
          <li>Vobiz does not offer local outbound calls to Saudi Arabia, and the UAE, Qatar and Sweden are not on its published country list. Each needs confirming with Vobiz before we promise anything there.</li>
        </ul>
      </div>

      <h3>Pricing by region</h3>
      <p>Each table starts with Vobiz, then the global players, then the local players to watch. A blank cell means the player is not in that country. &ldquo;Not available&rdquo; means we found no public price.</p>
      {REGIONS.map((g) => (
        <div key={g.name} className="hb-rg-block">
          <h3>{g.name}</h3>
          <div className="hb-table-wrap">
            <table>
              <thead><tr><th>Player</th>{g.countries.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {([['Vobiz', [g.vobiz]], ['Global players (US dollars per minute)', g.global], ['Local players to watch (as published, in their own currency)', g.local]] as [string, Row[]][]).map(([title, rows]) => (
                  <Fragment key={title}>
                    <tr><td colSpan={g.countries.length + 1} style={{ background: 'rgba(128,128,128,.1)' }}><b>{title}</b></td></tr>
                    {rows.map((r) => (
                      <tr key={title + r.name}>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{r.name}</b>{r.note && <div className="hb-small hb-muted" style={{ whiteSpace: 'normal', maxWidth: 190 }}>{r.note}</div>}</td>
                        {g.countries.map((c) => {
                          const n = title.startsWith('Local') ? undefined : Math.min(...nums(c, [g.vobiz, ...g.global.filter((x) => x !== IB)]));
                          return <td key={c} style={{ fontSize: title.startsWith('Local') ? 12 : undefined, textAlign: typeof r.cells[c] === 'number' ? 'right' : undefined }}><Price r={r} c={c} low={n} /></td>;
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <p className="hb-small hb-muted">
        Prices were read on 13 December 2026 from each player&rsquo;s own pricing page: Vobiz, Twilio, Plivo, Telnyx and Infobip. They are public list prices, not negotiated rates, and for local or fixed-line numbers only. Mobile rates are higher everywhere. * The page says &ldquo;starts at&rdquo;, meaning the cheapest route. Local players are shown with the ordinary phone tariff they publish, in their own currency, and mostly come from search summaries of their own pages that we did not open in full. They are not API rates and are not comparable with the global prices, so check each before quoting it. Brightcall, Edesy, Javna, Synthflow and Parloa are left out because they price per AI conversation, not per minute.
      </p>
    </div>
  );
}
