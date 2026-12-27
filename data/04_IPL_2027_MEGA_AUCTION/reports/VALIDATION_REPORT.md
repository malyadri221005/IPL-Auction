# IPL 2027 Mega Auction — Validation Report

- **Validated at:** 2026-12-18T16:30:11.303Z
- **Database:** `mega_auction_2027`
- **Overall status:** PASS
- **Unique squad players:** 249
- **Membership breakdown:** Retained=166, Auction Purchased=68, Traded=15, Unknown=0
- **Auction results:** Sold=68, Unsold=227

## Database Table Row Counts

| Table | Rows |
| --- | ---: |
| `mega_auction_2027_teams` | 10 |
| `mega_auction_2027_players` | 476 |
| `mega_auction_2027_squad_members` | 249 |
| `mega_auction_2027_auction_results` | 295 |
| `mega_auction_2027_scrape_runs` | 2 |

## Franchise-wise Squad Audit

| Code | Franchise | Extracted | Official | Retained | Auction Bought | Official Bought | Traded | Unknown | Overseas | Official OS |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CSK | Chennai Super Kings | 25 | 25 | 17 | 7 | 7 | 1 | 0 | 6 | 6 |
| DC | Delhi Capitals | 25 | 25 | 14 | 9 | 9 | 2 | 0 | 7 | 7 |
| GT | Gujarat Titans | 25 | 25 | 20 | 3 | 3 | 2 | 0 | 7 | 7 |
| KKR | Kolkata Knight Riders | 25 | 25 | 17 | 8 | 8 | 0 | 0 | 8 | 8 |
| LSG | Lucknow Super Giants | 25 | 25 | 15 | 8 | 8 | 2 | 0 | 6 | 6 |
| MI | Mumbai Indians | 24 | 24 | 15 | 8 | 8 | 1 | 0 | 7 | 7 |
| PBKS | Punjab Kings | 25 | 25 | 16 | 7 | 7 | 2 | 0 | 8 | 8 |
| RCB | Royal Challengers Bengaluru | 25 | 25 | 20 | 5 | 5 | 0 | 0 | 8 | 8 |
| RR | Rajasthan Royals | 25 | 25 | 17 | 6 | 6 | 2 | 0 | 8 | 8 |
| SRH | Sunrisers Hyderabad | 25 | 25 | 15 | 7 | 7 | 3 | 0 | 8 | 8 |

## Validation Checks

- [x] **all_10_franchises_present**: All 10 franchises present: CSK, DC, GT, KKR, LSG, MI, PBKS, RCB, RR, SRH
- [x] **all_squads_non_empty_and_match_official_totals**: All 10 teams match official squad totals (249 total)
- [x] **no_duplicate_players_within_same_squad**: Zero duplicate player names inside any franchise squad
- [x] **no_player_assigned_to_multiple_teams**: Every squad player belongs to exactly 1 franchise
- [x] **auction_purchase_counts_match_official**: All 10 teams' AUCTION_PURCHASED counts match official playersBought (68 total)
- [x] **overseas_counts_match_official**: All 10 teams match official overseas player counts
- [x] **all_squad_records_have_source_urls**: 100% of squad records retain official source URLs
- [x] **unsold_players_never_assigned_to_franchise**: All 227 UNSOLD players have winning_team_id = NULL
- [x] **sold_records_match_squads_and_prices**: All 68 SOLD records match winning franchise, AUCTION_PURCHASED type, and sold price
- [x] **exported_csvs_match_database_counts**: combined_csv=249 (db=249), auction_csv=295 (db=295), team_csv_mismatches=0, empty_csv_source_urls=0

## Data Completeness Notes

- Missing squad nationalities: 0
- Missing squad profile URLs: 0
- Duplicate normalized names in players table: 0

## Optional 282-Player Shortlist Reconciliation

- Shortlist file: `C:\Users\laksh\IPL-PKL\PKL1\data\03_IPL_2027_MINI_AUCTION\datasets\ipl_2027_player_master_dataset.csv`
- Total shortlist entries: 282
- Matched SOLD on official auction page: 66
- Matched UNSOLD on official auction page: 209
- Present in squad (non-auction): 0
- Not listed in official sold/unsold tables: 7
