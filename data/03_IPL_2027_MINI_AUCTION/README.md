# Dataset 03 — IPL 2027 Mini Auction (282-Player Shortlist & V2.2 Stats)

- **Dataset Key:** `IPL_2027_MINI`
- **Dedicated Database Name:** `ipl_2027_mini_auction`
- **Environment Variable:** `IPL_2027_MINI_DATABASE_URL`
- **Isolation:** **STRICTLY SEPARATE** from Dataset 04 (`mega_auction_2027`). Never mix the 282-player mini-auction shortlist with the official IPL 2027 Mega Auction squad/result records.

## Contents

- `database/` — isolated Prisma schema (`schema.prisma`) and idempotent SQL (`001_schema.sql`)
- `datasets/` — moved from legacy `data/ipl-2027/` plus copies of `ipl-2027-mini-players.json` (282 players), `ipl-2027-stats-registry-v2-2.json`, and `v2_2/` verified datasets
- `datasets/archive/` — superseded V1 registry moved from `src/shared/ipl-2027-stats-registry.json` (0 runtime references)
- `sources/` — `TATA_IPL_2027_Auction_List_3rd_December.pdf` (original also retained at repo root for existing code references)
- `reports/` — data collection summary, validation report, and V2.2/V2.2.1 audit reports

## Canonical Runtime Files (Retained in Place)

- `TATA_IPL_2027_Auction_List_3rd_December.pdf`
- `IPL_2027_VERIFIED_DATASET_V2/`, `V2_1/`, `V2_2/`, `V2_2_1/`
- `src/shared/ipl-2027-mini-players.json`, `src/shared/ipl-2027-stats-registry-v2-2.json`

## Database Status Note

`ipl_2027_mini_auction` is defined and ready to provision via `database/001_schema.sql`. Note that `ipl_auction_test` currently contains legacy V2.2 tables (`ipl_2027_player_stats`: 253 rows, `ipl_2027_competition_records`: 472 rows), which were **not** modified.
