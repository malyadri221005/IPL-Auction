# Dataset 01 — IPL 2026 Mega Auction

- **Dataset Key:** `IPL_2026_MEGA`
- **Dedicated Database Name:** `ipl_2026_mega_auction`
- **Environment Variable:** `IPL_2026_MEGA_DATABASE_URL`
- **Isolation:** Completely separate from `ipl_auction` (live app DB), `pkl_auction`, `ipl_2027_mini_auction`, and `mega_auction_2027`.

## Contents

- `database/` — isolated Prisma schema (`schema.prisma`) and idempotent SQL (`001_schema.sql`)
- `datasets/` — organized copies of `players-database.json` (274 IPL 2026 players), `player-stats-registry.json`, `player-images.json`, and `upto2026/*.csv`
- `teams/` — franchise metadata reference
- `reports/` — multi-source comparison and statistics audit reports
- `sources/` — source verification and provenance docs

## Canonical Runtime Files (Retained in Place)

To preserve existing Next.js/Vitest imports without breaking working code:
- `players-database.json`
- `Upto2026/*.csv`
- `src/shared/player-data.ts`, `src/shared/player-stats-registry.json`, `src/shared/player-images.json`
- `IPL_MULTI_SOURCE_STATISTICS_COMPARISON.csv`

## Database Status Note

`ipl_2026_mega_auction` is defined and ready to provision via `database/001_schema.sql`. The existing application database (`ipl_auction`) was **not** modified, renamed, or copied automatically.
