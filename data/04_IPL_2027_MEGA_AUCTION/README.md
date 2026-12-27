# Dataset 04 — IPL 2027 Mega Auction (`mega_auction_2027`)

- **Dataset Key:** `IPL_2027_MEGA`
- **Dedicated Database Name:** `mega_auction_2027` (**ACTIVE & VALIDATED — reused as-is, never overwritten**)
- **Environment Variable:** `MEGA_AUCTION_2027_DATABASE_URL`
- **Isolation:** **STRICTLY SEPARATE** from Dataset 03 (`ipl_2027_mini_auction` 282-player shortlist), Dataset 01 (`ipl_2026_mega_auction`), and Dataset 02 (`pkl_auction`).

## Validated Record Counts (Live MySQL `mega_auction_2027`)

| Table | Rows |
| --- | ---: |
| `mega_auction_2027_teams` | 10 |
| `mega_auction_2027_players` | 476 |
| `mega_auction_2027_squad_members` | 249 (166 Retained, 68 Auction Purchased, 15 Traded, 0 Unknown) |
| `mega_auction_2027_auction_results` | 295 (68 Sold, 227 Unsold) |
| `mega_auction_2027_scrape_runs` | 2 |

## Contents

- `database/` — copies of `prisma/mega-auction-2027/schema.prisma` and `001_create_database_and_schema.sql`
- `exports/` — `combined_squad_players.csv` (249), `auction_results.csv` (295), `teams_summary.csv` (10)
- `teams/` — individual franchise CSVs (`CSK.csv` .. `SRH.csv`)
- `sources/` — official `https://www.iplt20.com` provenance and verified `flag_nationality_map.json`
- `reports/` — `VALIDATION_REPORT.md` and `validation_report.json` (10/10 checks PASS)

## Scraper & Live DB Commands

```powershell
$env:MEGA_AUCTION_2027_DATABASE_URL="mysql://root@127.0.0.1:3306/mega_auction_2027"
npm run mega-auction-2027:db:check
npm run mega-auction-2027:validate
npm run mega-auction-2027:export
```

Raw HTML and rendered DOM audit snapshots live in `data/04_IPL_2027_MEGA_AUCTION/sources/snapshots/`.
