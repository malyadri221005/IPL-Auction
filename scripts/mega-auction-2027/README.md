# IPL 2027 Mega Auction — Official Website Scraper (`mega_auction_2027`)

Isolated, resumable scraper that extracts official IPL 2027 squad and auction
results data from `https://www.iplt20.com` and stores it in a **separate**
MySQL database named **`mega_auction_2027`**.

It never modifies or falls back to `DATABASE_URL`, `ipl_auction`,
`ipl_auction_test`, or any existing IPL 2026 / PKL database.

## Official Sources

- `https://www.iplt20.com/teams` (discovers all 10 official franchise URLs)
- `https://www.iplt20.com/auction/2027/teams` (official SSR summary, purses, counts, and 68 sold player records)
- `https://www.iplt20.com/auction/2027/teams?team=<CODE>` (official rendered squad table with `Retained` / `New` / `Traded` status)
- `https://www.iplt20.com/teams/<slug>/squad` (jersey numbers, overseas icon, country flag sprite, and player profile links)
- `https://www.iplt20.com/auction/2027/sold` (rendered sold table cross-check)
- `https://www.iplt20.com/auction/2027/unsold` (official unsold list)

`robots.txt` (`Disallow: /api/`) is strictly respected. The scraper never
calls `/api/` endpoints directly.

## Prerequisites

1. Node.js 22+ and project dependencies installed.
2. Python 3 with Playwright + Chromium installed (used by `playwright-helper.py`).
3. Local MySQL running (e.g., XAMPP MySQL on port `3306`).
4. Explicit environment variable pointing **only** to `mega_auction_2027`:

```powershell
$env:MEGA_AUCTION_2027_DATABASE_URL="mysql://root@localhost:3306/mega_auction_2027"
```

## Commands

```powershell
# 1. Generate the isolated Prisma Client (scripts/mega-auction-2027/generated-client)
npm run mega-auction-2027:generate

# 2. Create the `mega_auction_2027` database and tables idempotently (never drops anything)
npm run mega-auction-2027:db:create

# 3. Run the scraper (resumable; uses cached snapshots < 24h old unless --force is passed)
npm run mega-auction-2027:scrape
# Force fresh fetch from iplt20.com:
npx tsx scripts/mega-auction-2027/run-scrape.ts --force
# Dry run without DB writes:
npx tsx scripts/mega-auction-2027/run-scrape.ts --dry-run

# 4. Export CSV reports from `mega_auction_2027`
npm run mega-auction-2027:export

# 5. Independently validate database + exported CSVs
npm run mega-auction-2027:validate
```

## Outputs

Written directly to the canonical Dataset 04 folder `data/04_IPL_2027_MEGA_AUCTION/`:

- `exports/combined_squad_players.csv` — all franchise squad members
- `teams/<CODE>.csv` — one CSV per franchise (10 files)
- `exports/teams_summary.csv` — franchise counts and purse summary
- `exports/auction_results.csv` — official SOLD and UNSOLD auction records
- `reports/validation_report.json` & `reports/VALIDATION_REPORT.md` — independent audit results
- `sources/snapshots/` — raw HTML and rendered JSON snapshots for auditing & resumability

## Safety Guardrails

- Missing `MEGA_AUCTION_2027_DATABASE_URL` immediately aborts (no fallback to `DATABASE_URL`).
- Any URL targeting a database other than exact `mega_auction_2027` immediately aborts.
- Before every write phase, `SELECT DATABASE()` is queried and verified to equal `mega_auction_2027`.
- Unsold players are never assigned to a franchise.
- Profile URLs whose slug does not match the player name (e.g., source-site bugs) are rejected and logged instead of silently attaching wrong UUIDs.
