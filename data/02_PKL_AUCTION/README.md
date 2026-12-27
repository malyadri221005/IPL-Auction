# Dataset 02 — PKL Auction (Pro Kabaddi League)

- **Dataset Key:** `PKL_AUCTION`
- **Dedicated Database Name:** `pkl_auction`
- **Environment Variable:** `PKL_AUCTION_DATABASE_URL`
- **Isolation:** Strictly separated from all IPL datasets (2026 Mega, 2027 Mini, 2027 Mega).

## Contents

- `database/` — isolated Prisma schema (`schema.prisma`) and idempotent SQL (`001_schema.sql`)
- `datasets/` — organized copies of `pkl-players-database.json`, `pkl-player-stats-registry.json`, `pkl-player-images.json`
- `teams/` — `pkl-team-stats.json` (12 PKL franchises)
- `sources/` — ingestion CSV templates (`pkl_player_stats_template.csv`, `pkl_team_stats_template.csv`)

## Canonical Runtime Files (Retained in Place)

- `pkl-players-database.json`
- `src/shared/pkl-player-data.ts`, `src/shared/pkl-player-stats-registry.json`, `src/shared/pkl-team-stats.json`, `src/shared/pkl-player-images.json`
- `templates/pkl_player_stats_template.csv`, `templates/pkl_team_stats_template.csv`

## Database Status Note

`pkl_auction` is defined and ready to provision via `database/001_schema.sql`. It has not yet been seeded in local MySQL.
