# Auction Datasets — Four-Dataset Isolated Architecture

All auction datasets are strictly segregated into four independent folders and
four separate MySQL databases. **Never mix records across datasets** and
**never fall back silently to `DATABASE_URL`.**

| # | Folder | Dataset Key | Expected MySQL DB | Env Variable |
| - | --- | --- | --- | --- |
| 1 | `data/01_IPL_2026_MEGA_AUCTION/` | `IPL_2026_MEGA` | `ipl_2026_mega_auction` | `IPL_2026_MEGA_DATABASE_URL` |
| 2 | `data/02_PKL_AUCTION/` | `PKL_AUCTION` | `pkl_auction` | `PKL_AUCTION_DATABASE_URL` |
| 3 | `data/03_IPL_2027_MINI_AUCTION/` | `IPL_2027_MINI` | `ipl_2027_mini_auction` | `IPL_2027_MINI_DATABASE_URL` |
| 4 | `data/04_IPL_2027_MEGA_AUCTION/` | `IPL_2027_MEGA` | `mega_auction_2027` | `MEGA_AUCTION_2027_DATABASE_URL` |

## Important Isolation Rules

- **IPL 2027 Mini Auction (`03_`) vs IPL 2027 Mega Auction (`04_`):**
  Two distinct datasets. `03_` holds the 282-player mini-auction shortlist PDF &
  V2.2 2026 multi-competition stats; `04_` holds the official IPL 2027 Mega Auction
  squads (10 teams, 249 players) and auction results (68 sold, 227 unsold) stored
  in the existing validated `mega_auction_2027` database.
- **Centralized configuration layer:** `src/lib/datasets/`
- **Read-only metadata endpoint:** `GET /api/datasets`
- **Verification script:** `npm run datasets:verify`
