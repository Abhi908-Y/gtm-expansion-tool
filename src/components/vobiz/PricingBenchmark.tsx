// Public per-minute list prices for outbound calls to a local number, read from each provider's own pricing page on 13 December 2026.
type Price = number | string; // a number is USD per minute; a string says why there is none
type Row = { region: string; country: string; vobiz: Price; twilio: Price; plivo: Price; telnyx: Price; from?: ('vobiz' | 'plivo')[] };
const P = ['vobiz', 'twilio', 'plivo', 'telnyx'] as const;
const NAME = { vobiz: 'Vobiz', twilio: 'Twilio', plivo: 'Plivo', telnyx: 'Telnyx' };

// "from" lists the providers whose page says "starts at" (their cheapest route to that country)
const ROWS: Row[] = [
  { region: 'Southeast Asia', country: 'Singapore', vobiz: 0.02, twilio: 0.0423, plivo: 0.034, telnyx: 0.02, from: ['plivo'] },
  { region: 'Southeast Asia', country: 'Malaysia', vobiz: 0.045, twilio: 0.0555, plivo: 0.045, telnyx: 0.035 },
  { region: 'Southeast Asia', country: 'Indonesia', vobiz: 0.09, twilio: 0.1077, plivo: 0.09, telnyx: 0.0688, from: ['vobiz'] },
  { region: 'Southeast Asia', country: 'Philippines', vobiz: 0.153, twilio: 0.2066, plivo: 0.3, telnyx: 0.168, from: ['vobiz', 'plivo'] },
  { region: 'Europe', country: 'United Kingdom', vobiz: 0.0075, twilio: 0.0158, plivo: 0.0075, telnyx: 0.0042, from: ['plivo'] },
  { region: 'Europe', country: 'Netherlands', vobiz: 0.011, twilio: 0.0179, plivo: 0.0145, telnyx: 0.01, from: ['vobiz', 'plivo'] },
  { region: 'Europe', country: 'Germany', vobiz: 0.0096, twilio: 0.0283, plivo: 0.0135, telnyx: 0.01, from: ['vobiz', 'plivo'] },
  { region: 'Middle East', country: 'Saudi Arabia', vobiz: 'Not supported', twilio: 0.1738, plivo: 0.18, telnyx: 0.11, from: ['plivo'] },
  { region: 'Middle East', country: 'UAE', vobiz: 'Not listed', twilio: 0.3635, plivo: 0.229, telnyx: 0.22, from: ['plivo'] },
];

const usd = (n: number) => `$${n.toFixed(4)}`;

function verdict(r: Row) {
  if (typeof r.vobiz !== 'number') return String(r.vobiz);
  const nums = P.map((p) => r[p]).filter((x): x is number => typeof x === 'number');
  const min = Math.min(...nums);
  if (r.vobiz === min) return nums.filter((x) => x === min).length > 1 ? 'Ties for lowest' : 'Lowest';
  const who = P.filter((p) => r[p] === min).map((p) => NAME[p]).join(', ');
  return `+${Math.round((r.vobiz / min - 1) * 100)}% vs ${who}`;
}

export default function PricingBenchmark() {
  return (
    <div className="hb-content">
      <p className="hb-lead">What Vobiz charges for outbound calls to a local number, next to Twilio, Plivo and Telnyx, in the nine countries we compared. The lowest price in each row is in bold.</p>
      <div className="hb-table-wrap">
        <table>
          <thead>
            <tr><th>Country</th>{P.map((p) => <th key={p} style={{ textAlign: 'right' }}>{NAME[p]}</th>)}<th>Vobiz against the lowest</th></tr>
          </thead>
          <tbody>
            {ROWS.map((r, i) => {
              const nums = P.map((p) => r[p]).filter((x): x is number => typeof x === 'number');
              const min = Math.min(...nums);
              return (
                <tr key={r.country} style={i && ROWS[i - 1].region !== r.region ? { borderTop: '2px solid var(--line)' } : undefined}>
                  <td><b>{r.country}</b><div className="hb-small hb-muted">{r.region}</div></td>
                  {P.map((p) => {
                    const v = r[p];
                    return <td key={p} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{typeof v === 'number' ? <span style={v === min ? { fontWeight: 700 } : undefined}>{usd(v)}{r.from?.includes(p as 'vobiz' | 'plivo') ? '*' : ''}</span> : <span className="hb-muted">{v}</span>}</td>;
                  })}
                  <td>{verdict(r)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="hb-panel">
        <strong>What it shows</strong>
        <ul>
          <li>Vobiz is below Twilio in all seven countries where it publishes a rate, by 16% to 66%.</li>
          <li>Telnyx is the lowest in most countries. Price alone will not win a customer who already uses it, so the pitch has to rest on reliability, number quality and local numbers.</li>
          <li>Vobiz does not offer local outbound calls to Saudi Arabia, and the UAE is not on its published country list. Both need confirming with Vobiz before we promise anything there.</li>
        </ul>
      </div>
      <p className="hb-small hb-muted">US dollars per minute, public list prices read on 13 December 2026. Local or fixed-line numbers only; mobile rates are higher everywhere. * The provider's page says &ldquo;starts at&rdquo;, meaning its cheapest route. These are not negotiated or volume rates, and number rental is not compared. Sources: <a href="https://www.vobiz.ai/pricing/" target="_blank" rel="noopener noreferrer">Vobiz</a>, <a href="https://www.twilio.com/en-us/voice/pricing/sg" target="_blank" rel="noopener noreferrer">Twilio</a>, <a href="https://www.plivo.com/voice/pricing/sg/" target="_blank" rel="noopener noreferrer">Plivo</a>, <a href="https://telnyx.com/pricing/elastic-sip" target="_blank" rel="noopener noreferrer">Telnyx</a>.</p>
    </div>
  );
}
