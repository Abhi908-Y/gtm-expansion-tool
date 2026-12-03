# GTM Expansion Tool

**Live:** https://gtm-expansion-tool.vercel.app

Plan which countries a company should enter first. Give it a company, its website and the regions you are considering. It screens every country, scores each one from public data, maps the competitors, and shows the source behind every figure so you can challenge it.

## What works today

| Step | What it does |
|---|---|
| Company profile | Reads the company's own pages and Google News. Gemini fills seven fields; a claim is kept only if its quote appears word for word on a page the tool read. |
| Country screening and scoring | Hard gates (comprehensive sanctions, FATF call-for-action list, your own legal and payment calls), then five weighted criteria: market size (IMF), AI use (Microsoft AI Diffusion, Eurostat), competition, ease of selling (EF English index, time difference, B2B rules) and partner base. Missing figures use the regional median and are flagged. |
| Competitor map | Classifies competitors as platform, telco, AI platform or wholesaler, with a quoted source for the type and for each country where they operate. Global or local is decided by code from that evidence. |

| Outreach | Builds an ideal-customer profile from your plan, then for each target account researches the industry shift, the company and its trigger, and the buying committee with named people; grades its own research; and writes three emails and a LinkedIn sequence per person. Research is done with Google Search on and the sources it consulted are listed. Nothing is sent. |

| Strategy | Region order with reasons read from the data, target markets in entry order with competitors present, a researched playbook per region (research focus, lead segments, hook, rules with sources, channels, partners, working rhythm), and a 13-week plan: funnel worked backwards from the number of leads, weekly targets, CSV and print-to-PDF export. The funnel rates are the build brief's planning assumptions and are editable. |

| Research everything | One button (and automatic for a new plan) runs the whole pipeline: screening, company profile, competitor discovery and analysis, ICP, three target accounts with drafts, and a playbook per region, with live progress. Slow jobs run in parallel inside one request so saves never overwrite each other. The browser tab has to stay open; run it again to fill anything that is missing. |
| Ask AI | A chat that answers only from the plan's own data, your notes and (optionally) a labelled web search. It can also propose changes: add a country or region, add or remove competitors and accounts, set readiness, rule a country out (with your reason), change the funnel, save a note, start the research, or download Excel/CSV. Nothing changes until you press **Do it**; the server re-checks every proposal first. Figures not found in the data are flagged, and evidence excerpts are kept only if they appear verbatim in the plan. |
| Voice | A mic button on the free-text fields uses the browser's speech recognition (Chrome, Edge, Safari). |

| Outreach desk | One table of every person at every target account: tick people (or select all), then create Gmail drafts, send (behind a confirmation, and only drafts that passed the checks), copy LinkedIn notes, open a single email in your mail app, or download the contact sheet as CSV (company, then people in decision order, with email, LinkedIn, phone and all drafts). |
| Bulk readiness | Tick countries, or use "Ready for all", to set readiness in one go. |

Not built yet: Apollo contacts (personal phone numbers need it).

### Vobiz AI International Expansion Strategy (pinned on the home page, `/vobiz`)

The project research in the layout of the project page: steps 1 to 8, a progress meter, and under the market and competitor pages the tool's own checked findings. Step 4 is a working outreach CRM; the Ask AI assistant (bottom right) knows the research, and the light/dark switch is in the top bar. `/p/vobiz` is the same company as a full plan with the tool's research tabs.

**Customer prospecting** has a tab per region (Southeast Asia first). Each region lists its companies in two categories, partner and customer. A row shows the company, the signals for why it fits, the channel fit, the contact, email, LinkedIn, the level reached (L1, L2, L3), the outreach buttons and the reply. Tabs filter by stage: Not connected, Level 1, 2 or 3 connected, Replied, Meeting set. Press a company name for its window: timeline, the reply read from Gmail, and the next email as an editable draft scored by a rubric.

- **Levels.** Level 1 is the first touch (LinkedIn note, LinkedIn message, first email), level 2 the follow-up, level 3 the last offer. A step counts when it is sent from the CRM or marked as sent.
- **Draft rubric** (100 points, pass mark 80): follows the Vobiz team's notes: opens with a real signal about them, one clear ask (a test account or a quick look), only facts Vobiz has approved, a fit line for partner or customer, 90 words or fewer before the sign-off, a subject of 2 to 4 lowercase words with no digits or "AI". Sending is locked below the pass mark, while a placeholder is in the text, or while the wording names customers or figures Vobiz has not approved. Wording written as `[[a|b|c]]` rotates between people so a batch does not read the same.
- **Personalised first emails.** **Write emails from signals** (bulk bar) writes email 1 for each ticked person: one opening sentence taken only from what we hold about that company (a client or platform it works with, what it sells), then the team's structure with an outcome that fits the person's job (founder, tech, product, other). The sentence is rejected, and nothing saved, if it names anything not in our facts; a person's own edited draft is kept. Follow-ups use the team's templates.
- **Send from.** Optional "Send from" address in Settings (for example a Vobiz AI mailbox). Gmail sends as it only when that address is a verified "Send mail as" alias on the connected account, which the domain admin sets up; otherwise Gmail sends from the connected account.
- **Your own link.** `/vobiz/open/<workspace id>` puts a workspace into the browser that opens it, so a workspace filled by script (contacts through Apollo) shows up there.
- **Replies.** With Gmail connected, the replies to emails sent from the CRM are read on open, every five minutes while the page is open, and on "Sync now". Only the threads of emails the tool sent are read. Connecting needs the read permission too: disconnect and connect again if replies cannot be read.
- **Excel.** "Download Excel" gives a sheet per region and one for all, with Company name, Person name, Email, LinkedIn, Company type, and for each level a "connect done" Yes/No column and a "connect date" column (blank when not done).
- **Recheck for new customers** (the button; nothing runs by itself) looks for companies not on the list, country by country, from up to three sources you tick: web research (no Apollo credits), Apollo company search (about one credit per search of up to 100), and Apollo's AI assistant (told to search only; credits vary). Using the Apollo sources needs `APOLLO_API_KEY` and a tick that allows the credits. A company from any source is added only when its own website opens, its name is on it and a fetched page backs the claim with a quote; new ones are tagged "New". "Stop when the region reaches 200" ends the run early. "Find contacts" lists people at a company (free) before you choose whom to add with an email (uses credits). "Also check for new competitors" asks the competitor finder for suggestions.
- **Select and bulk actions.** Every company has a tick box, plus "Select all shown". With companies ticked, **Get contacts through Apollo** searches Apollo for the people we sell to at each company (free), then gets the email of up to 1 to 4 of them per company (tech, product and founder roles first) (uses Apollo credits). It shows the most credits it can use and waits for you to allow it; nothing is emailed. The other bar actions (start the sequence, email, LinkedIn, WhatsApp, stage, remove) apply to the people among the ticked companies.
- **Toward 200 per region.** The target is 200 companies a region; the Recheck window shows how far each region is. Reaching it depends on running the button. `scripts/grow-vobiz-accounts.ts` runs the web recheck over every country in the background and keeps the verified results.
- **Import** Apollo CSV exports in the browser. People are stored in your own workspace, never in the repository.
- LinkedIn does not allow tools to send for you: the CRM writes each message, you send it and press "I sent it". WhatsApp opens a pre-typed chat you send yourself.

The site does not show the mentor and expert inputs, assumptions, open questions or the checklist (only its progress bar); those live in the owner's own artifact document, which is updated whenever the site changes. Regenerate the research data from the saved artifact with `node scripts/extract-vobiz-hub.mjs <artifact.html>`; `scripts/research-vobiz-accounts.ts` is the batch version of the recheck.
### Gmail setup (once, by the site owner)

1. In Google Cloud, create a project, enable the **Gmail API**, and configure the OAuth consent screen (External; add yourself as a test user).
2. Create an **OAuth client ID** of type *Web application* with these redirect URIs: `http://localhost:3000/api/google/callback` and `https://YOUR-SITE/api/google/callback`.
3. Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_SECRET` (any long random string) in `.env` and in Vercel.
4. Open a plan (Outreach) or the Vobiz workspace (Customer prospecting, Templates and Gmail) and press **Connect Gmail**.

The permissions requested are `gmail.compose` (create drafts and send) and `gmail.readonly` (read the threads of emails the tool sent, to show replies); it does not search the inbox. While the Google app is in testing, only listed test users can connect; letting anyone connect needs Google's app verification.

The finished Vobiz.ai example opens from the home page and costs nothing to view.

## Run it locally

```bash
npm install
cp .env.example .env     # then fill in GEMINI_API_KEY and GEMINI_MODEL
npm run dev              # http://localhost:3000
npm test
```

Plans are saved as JSON files under `data/plans/` while `DATABASE_URL` is empty.

Command-line helpers: `npm run scrape -- vobiz.ai` reads a site, `npm run research -- vobiz.ai --name Vobiz` builds a profile.

## Deploy

1. Create a Neon project and copy its connection string into `DATABASE_URL`.
2. Import the repository into Vercel and add `GEMINI_API_KEY`, `GEMINI_MODEL` and `DATABASE_URL`.
3. The `plans` table is created on first use.

## How the outreach step decides what to trust

The model researches and writes; code decides what stands.

- A step that consulted no web sources cannot carry the label "verified".
- Emails are kept only if the company published them on its own pages (read through the robots-respecting scraper). LinkedIn links are kept only if they are real profile URLs.
- A separate grading pass removes research items that name no real source, and the drafting step never sees them.
- Email length, subject length, the 300-character LinkedIn limit and banned phrases are counted in code.
- Drafts may state only the product facts found, with quotes, on the company's own site.
- Draft quality is scored from the graded sentences, not from the grader's own totals.

The staging (ICP, industry, company, people, drafts, grading) follows the open-source [ares-brain](https://github.com/ashish1497/ares-brain) outreach agent, used with its owner's permission. Prompts and checks were rewritten for this tool.

## How it is built

Next.js (App Router) with TypeScript, Neon Postgres, Google Gemini. The scoring, gates and verdicts are plain functions in `src/screen`, so the same input always gives the same answer; the model only reads pages and writes text. Data loaders for each public source are in `src/data/sources.ts`.

## Things to know before sharing the link

- **There are no usage limits.** Every visitor's runs use the site owner's Gemini key. Add limits before the link spreads.
- **Plans belong to a browser.** There are no accounts. A secret cookie identifies the workspace, so clearing cookies loses access to saved plans.
- **The server fetches URLs that visitors type.** Requests to private or internal addresses are refused, including through redirects. The check does not pin the address to the connection, so a determined DNS-rebinding attack is not ruled out.
- **LinkedIn, Facebook, Instagram, X and TikTok are never scraped**, because their terms forbid it.
- **Default scoring bands are the tool's own.** The original Vobiz sheet's cut-offs were not available, so scores differ from it. The comparison table in the Vobiz example shows by how much.
- **Some inputs are judgement, not data**: B2B calling rules, competition, partner base outside Europe, and country readiness. They are entered by a person with a stated reason.
- Competitor "reach" shows what the pages the tool read prove. It is a floor, not the competitor's full coverage.
