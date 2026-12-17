'use client';
// 2027 event calendar for the Priority 1 countries, one tab per region, with partner events and customer events kept apart.
// Dates, footfall and prices were read from organiser pages, press releases and booth resellers in December 2026. Where nothing public was found the cell says so.
import { useState } from 'react';

type Ev = { name: string; where: string; why: string; date: string; dateNote?: string; foot: string; co: string; cost: string; costNote?: string };
type Reg = { name: string; countries: string; partner: Ev[]; customer: Ev[] };

const NP = 'Not published';

const REGIONS: Reg[] = [
  {
    name: 'Southeast Asia',
    countries: 'Singapore, Philippines, Indonesia',
    partner: [
      { name: 'CCW Asia (inside CX Asia Week)', where: 'Singapore', why: 'Contact-centre and CX technology buyers and vendors in one room. The closest fit to voice AI and telephony partners.', date: '16–17 Jun', dateNote: 'Week runs 15–18 Jun. Organiser page.', foot: 'Total not published. 90% CX and contact-centre practitioners; Singapore 30%, Philippines 20%, Malaysia 15%.', co: 'Exhibitor count not published', cost: '$9–14k', costNote: 'Organiser lists a first-time package at S$6,999 + GST (about $5.2k) for the stand.' },
      { name: 'Contact Center Show Singapore', where: 'Singapore', why: 'Contact-centre software and outsourcers, who are likely to resell numbers.', date: '6–7 Apr', dateNote: 'From a listing.', foot: NP, co: NP, cost: '$9–16k', costNote: 'No price found. Estimated from small-booth costs in Singapore.' },
      { name: 'Asia Tech x Singapore', where: 'Singapore', why: 'Large telecom and AI show (includes CommunicAsia). Carriers, AI platforms and enterprises.', date: '26–28 May', dateNote: 'Official.', foot: NP, co: NP, cost: '$14–19k', costNote: 'A reseller lists a 9 sqm booth at about $8.4k. Organiser does not publish rates.' },
      { name: 'World AI Show Indonesia', where: 'Jakarta, Indonesia', why: 'AI companies and leaders in Indonesia, the third Southeast Asia priority country.', date: '15–16 Jun', dateNote: 'From a listing. The 2026 edition ran 7–8 Jul.', foot: '1,000+ business and technology leaders promised for 2026 (pre-event).', co: NP, cost: '$5–15k', costNote: 'No price found. Estimate.' },
      { name: 'Contact Islands (CXAP)', where: 'Cebu, Philippines', why: 'The Philippines contact-centre industry, the biggest outsourcing base in the region.', date: 'July (probably)', dateNote: 'Date to be confirmed. 2024 was in July.', foot: NP, co: NP, cost: '$5–15k', costNote: 'No price found. Estimate.' },
    ],
    customer: [
      { name: 'Singapore FinTech Festival', where: 'Singapore', why: 'Banks, payments and fintech firms that run voice and AI calling.', date: '10–12 Nov', dateNote: 'Listings. One source differs.', foot: '65,000 participants (2025)', co: '600+ exhibitors and sponsors (2025)', cost: '$12–17k', costNote: 'A reseller lists S$1,050 per sqm for a standard booth (about S$9,450 for 9 sqm).' },
      { name: 'NRF APAC', where: 'Singapore', why: 'Retail and e-commerce brands. A general show, so fit is lower.', date: '1–3 Jun', foot: NP, co: NP, cost: '$10–20k', costNote: 'No price found. Estimate.' },
      { name: 'FutureCIO Philippines', where: 'Philippines', why: 'Technology heads of large Philippine companies.', date: '18 Mar', dateNote: 'Date read from a listing address.', foot: NP, co: NP, cost: '$5–12k', costNote: 'No price found. Estimate.' },
      { name: 'Digital Transformation Summit Manila', where: 'Manila, Philippines', why: 'Enterprise technology buyers in the Philippines.', date: '12 May', dateNote: 'Date read from a listing address.', foot: NP, co: NP, cost: '$5–12k', costNote: 'No price found. Estimate.' },
      { name: 'DTI-CX', where: 'Jakarta, Indonesia', why: 'CX leaders at Indonesian companies.', date: '4–5 Aug', dateNote: 'Tentative.', foot: NP, co: NP, cost: '$5–15k', costNote: 'No price found. Estimate.' },
    ],
  },
  {
    name: 'Middle East',
    countries: 'UAE, Saudi Arabia',
    partner: [
      { name: 'LEAP', where: 'Riyadh, Saudi Arabia', why: 'The largest tech event in Saudi Arabia. AI platforms, telecoms and the government in one place.', date: '12–15 Apr', dateNote: 'Listings.', foot: '200,000+ attendees (organiser, pre-event)', co: '1,800 global brands (organiser)', cost: '$22–27k', costNote: 'A reseller lists $17,200 for a 9 sqm booth. That listing carried 2026 dates, so it may be last year’s price.' },
      { name: 'GITEX Global', where: 'Dubai, UAE', why: 'The biggest tech show in the region. AI, telecom and cloud companies from 180 countries.', date: 'Early Dec', dateNote: 'Estimated. The 2026 show ran 7–11 Dec.', foot: '200,000+ visitors expected (2025 projection; no final count found)', co: '6,800 exhibitors, 2,000 startups, 1,200 investors (2025)', cost: '$25–45k', costNote: 'No price found. Estimate.' },
      { name: 'GAIN Summit', where: 'Riyadh, Saudi Arabia', why: 'Saudi AI summit run by SDAIA. Good for AI platform partners and government buyers.', date: '7–9 Sep', dateNote: 'Reported.', foot: '30,000+ delegates (2024)', co: '450+ speakers from 100 countries (2024)', cost: 'Ask organiser', costNote: 'Sells sponsorship packages. No price found.' },
      { name: 'Dubai AI Week', where: 'Dubai, UAE', why: 'AI companies, investors and government. Includes the Dubai AI Festival.', date: 'April (to confirm)', dateNote: '2026 ran 6–10 Apr. Sources differ.', foot: '20,000+ expected for the 2026 festival (projection)', co: '200+ exhibitors expected (2026 projection)', cost: 'Ask organiser', costNote: 'No price found.' },
      { name: 'CX Live Show Middle East', where: 'Dubai, UAE', why: 'Customer-experience and contact-centre technology in the UAE.', date: '29–30 Sep', dateNote: 'From a listing.', foot: NP, co: NP, cost: '$10–20k', costNote: 'No price found. Estimate.' },
    ],
    customer: [
      { name: 'Cityscape Global', where: 'Riyadh, Saudi Arabia', why: 'Real-estate developers and agents, a target customer group that makes high volumes of calls.', date: '1–4 Feb', dateNote: 'Official.', foot: '172,000 attendees (2024)', co: '577 exhibitors, 265 international (2025)', cost: '$10–35k', costNote: 'Organiser gives prices only by enquiry. Estimate.' },
      { name: 'Seamless Middle East', where: 'Dubai, UAE', why: 'Payments, retail and e-commerce companies.', date: '24–26 May', dateNote: 'Official venue page. One source says 25–26.', foot: NP, co: NP, cost: '$10–25k', costNote: 'No price found. Estimate.' },
      { name: 'FII10', where: 'Riyadh, Saudi Arabia', why: 'Investors and large companies. A generic show, so fit is lower.', date: '25–28 Oct', foot: NP, co: NP, cost: 'Not for exhibiting', costNote: 'Invitation-style forum. Treat as attend only.' },
    ],
  },
  {
    name: 'Europe',
    countries: 'Germany, United Kingdom, Netherlands',
    partner: [
      { name: 'CCW Berlin', where: 'Berlin, Germany', why: 'Contact-centre technology and services in Germany.', date: '22–25 Feb', dateNote: 'Estimated from a listing. A calendar also lists CallCenter World (a different event) for Nov.', foot: NP, co: NP, cost: '$15–40k', costNote: 'Prices only through a sales contact. Estimate.' },
      { name: 'Chatbot Summit Berlin', where: 'Berlin, Germany', why: 'Conversational AI and voice agent builders. A direct partner audience.', date: '7–8 Apr', dateNote: 'One listing.', foot: 'Series total of 10,000+ across all editions. Single-edition count not found.', co: NP, cost: '$5–15k', costNote: 'No price found. Estimate.' },
      { name: 'CCW UK Summit', where: 'London, UK', why: 'UK contact-centre buyers and vendors.', date: '24–26 May', dateNote: 'Listing.', foot: NP, co: NP, cost: '$15–40k', costNote: 'Prices only through a sales contact. Estimate.' },
      { name: 'London Tech Week', where: 'London, UK', why: 'Large UK tech showcase with many AI companies.', date: '7–11 Jun', dateNote: 'Official. Expo 7–9 Jun.', foot: '30,000+ attendees (organiser). Other sources say 20,000 or about 3,500.', co: '200+ exhibitors (organiser). Other sources say 500+.', cost: '$25–60k', costNote: 'Packages are tailored. No price found.' },
      { name: 'CCW Europe Summit', where: 'Amsterdam, Netherlands', why: 'Contact-centre technology buyers and vendors in the Netherlands.', date: '12–14 Oct', dateNote: 'Listing.', foot: NP, co: NP, cost: '$15–40k', costNote: 'Prices only through a sales contact. Estimate.' },
      { name: 'Capacity Europe', where: 'London, UK', why: 'Carriers, telecom and wholesale voice providers. Strong for interconnect and partners.', date: '19–21 Oct', dateNote: 'Listings.', foot: '2,568 attendees (2026, aggregator)', co: '287 exhibitors (2026, aggregator)', cost: '$20–50k', costNote: 'No price found. Estimate.' },
      { name: 'AI & Big Data Expo Europe', where: 'Amsterdam, Netherlands', why: 'AI companies and enterprise buyers.', date: 'About 19–20 Oct', dateNote: 'Unverified. 2026 listing says 20–21 Oct.', foot: '8,000 expected (2026 projection)', co: '300 exhibitors expected (2026 projection)', cost: '$10–25k', costNote: 'No price found. Estimate.' },
      { name: 'Conversational AI & CX Summit', where: 'Munich, Germany', why: 'Voice and conversational AI companies in Germany.', date: '9–10 Nov', dateNote: 'One listing.', foot: NP, co: NP, cost: '$5–15k', costNote: 'Attendee tickets from about €845. No stand price found.' },
    ],
    customer: [
      { name: 'Money20/20 Europe', where: 'Amsterdam, Netherlands', why: 'Banks, payments and fintech companies, a core customer group.', date: '8–10 Jun', dateNote: 'Official.', foot: 'About 7,500 attendees (2025)', co: '2,200+ companies (2025)', cost: '$25–60k', costNote: 'Packages are customised. A contractor lists a 9 sqm turnkey stand at €4,800 (stand build only).' },
      { name: 'DMEXCO', where: 'Cologne, Germany', why: 'Marketing and digital companies. A generic show, so fit is lower.', date: '22–23 Sep', foot: NP, co: NP, cost: '$26–35k', costNote: 'The 2025 entry package was from €17,500, plus fees.' },
      { name: 'Contact Centre & CX Expo', where: 'London, UK', why: 'UK contact-centre leaders who buy telephony.', date: '17–18 Nov', dateNote: 'Listing.', foot: NP, co: NP, cost: '$10–25k', costNote: 'No price found. Estimate.' },
    ],
  },
];

function Table({ rows, cols }: { rows: Ev[]; cols: string[] }) {
  return (
    <div className="hb-table-wrap">
      <table>
        <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.name}>
              <td><b>{e.name}</b><div className="hb-small hb-muted">{e.where}</div></td>
              <td>{e.why}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{e.date}{e.dateNote && <div className="hb-small hb-muted" style={{ whiteSpace: 'normal' }}>{e.dateNote}</div>}</td>
              <td>{e.foot === NP ? <span className="hb-muted">{NP}</span> : e.foot}</td>
              <td>{e.co === NP || e.co.startsWith('Exhibitor count') ? <span className="hb-muted">{e.co}</span> : e.co}</td>
              <td>{e.cost}{e.costNote && <div className="hb-small hb-muted">{e.costNote}</div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Events() {
  const [region, setRegion] = useState(REGIONS[0].name);
  const g = REGIONS.find((r) => r.name === region)!;
  const cols = ['Event', 'Why it matters for Vobiz', 'Dates (2027)', 'Footfall', 'Companies', 'Approx. cost of a stand'];
  return (
    <div className="hb-content hb-view">
      <h2>Offline events in 2027</h2>
      <p className="hb-lead">Offline events in our Priority 1 countries. Partner events are for meeting voice AI, call-centre and telecom companies that could resell Vobiz. Customer events are for meeting the companies in our ideal customer profile.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0 4px' }}>
        {REGIONS.map((r) => <button key={r.name} className={`btn sm ${r.name === region ? '' : 'ghost'}`} aria-pressed={r.name === region} onClick={() => setRegion(r.name)}>{r.name} · {r.partner.length + r.customer.length}</button>)}
      </div>
      <p className="hb-small hb-muted">{g.name}: {g.countries}.</p>

      <h3>Partner events · {g.partner.length}</h3>
      <p className="hb-small hb-muted">Good when the companies exhibiting or speaking are voice AI platforms, call-centre software, AI agencies or telecom resellers.</p>
      <Table rows={g.partner} cols={cols} />

      <h3>Customer events · {g.customer.length}</h3>
      <p className="hb-small hb-muted">Good when companies in our ideal customer profile attend: banks, real estate, logistics and others that run high call volumes. Many of these are general shows, so fit is harder to judge.</p>
      <Table rows={g.customer} cols={cols} />

      <div className="hb-panel">
        <strong>How to read the numbers</strong>
        <ul>
          <li><b>Cost</b> is a rough all-in figure for a small stand of about 9 sqm in US dollars: the space and basic shell, graphics and furniture ($2–4k), shipping, and travel and hotel for two people ($3–6k). Only the stand price under each cost is a quote; the rest is our estimate. Most organisers do not publish prices, and several quotes come from booth resellers.</li>
          <li><b>Footfall and companies</b> are the organisers&rsquo; own figures where we found them, usually from the last edition or a pre-event projection. Where aggregators disagree, both are shown. &ldquo;Not published&rdquo; means we found no figure.</li>
          <li><b>Dates</b> were taken from organiser pages and listings in December 2026. Confirm each one before booking.</li>
          <li>Three clashes: 15–18 Jun (Singapore against Jakarta), 7–11 Jun (London against Amsterdam) and 9–12 Nov (Munich against Singapore).</li>
        </ul>
      </div>
    </div>
  );
}
