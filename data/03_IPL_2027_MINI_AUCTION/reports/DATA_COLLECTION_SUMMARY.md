# Data collection summary

As of 10 December 2026 (Asia/Calcutta). Generated from the supplied sources, five newly downloaded official Cricsheet archives, and the live V7 state-league run. Windows DNS/HTTPS succeeded outside the restricted shell sandbox; Microsoft Edge launched through Playwright successfully.

## Coverage

- Official auction list: **282 players**; all represented in the master CSV and app JSON (**100.00% player-list coverage**).
- Players with at least one confidently matched source record: **230 / 282 (81.56%)**. This is the verified statistical coverage denominator: unique auction players with one or more accepted 2026 source-player/competition records divided by all official auction players. It does not assert all statistics or competitions are complete.
- Current field-completeness labels: COMPLETE **205**, PARTIAL **25**, NO_2026_DATA **52**. COMPLETE means against captured fields/source scope only.
- Change vs task-start backup: **54 newly verified players** (Aaryavir Sehwag, Ankit Dabas, Anshuman Hooda, Bevon Jacobs, Billy Stanlake, Blair Tickner, Connor Esterhuizen, Daryl Mitchell, Dian Forrester, Divansh Rawat, Duan Jansen, Dunith Wellalage, Eathan Bosch, Gerald Coetzee, Harsh Tyagi, Harvansh Pangalia, Hrithik Shokeen, Jake Fraser-McGurk, James Coles, Jason Smith, Jayden Seales, Kartik Siddhu, Keemo Paul, Kuldip Yadav, Kwena Maphaka, Maheesh Theekshana, Mahli Beardman, Matthew Fisher, Matthew Forde, Michael Bracewell, Mohit Ulva, Money Grewal, Naman Tiwari, Nathan Smith, Nqobani Mokoena, Ottneil Baartman, Rachin Ravindra, Rahul Tripathi, Riley Meredith, Rishabh Rajput, Rituraj Sharma, Rohan Rana, Roston Chase, Shai Hope, Shamar Joseph, Shamar Springer, Shikhar Mohan, Sineth Jayawardena, Sonny Baker, Sunil Kumar, Vijay Kumar, Vishal Nishad, Yash Dabas, Zak Foulkes); **2 prior player assignments removed after identity review** (Allah Mohammad Ghazanfar, Vanshaj Sharma), for a net coverage gain of **52** players. **201 source-record IDs became accepted** and **42 prior accepted IDs were removed** (net 159); **25** baseline ambiguous rows are now accepted and **182** remain ambiguous. Of the **2682** baseline unmatched rows, **47** are now accepted, **45** moved to review, **2160** remain unmatched, and **430** no longer occur as distinct source-player/competition keys after refresh/deduplication.
- Competition labels represented among accepted league-history rows: **30**.
- Local player-competition source records: **5729** (Cricsheet + live V7 state league); accepted source mappings **408** across 230 players. Every row has a source URL; retrieval timestamps are present for **4071/5729** rows, including V7 collection timestamps and the five newly downloaded archives.
- Unresolved candidate mappings: **382**; **4939** source rows with no approved auction-player match remain UNMATCHED and were not assigned.
- Supplied independent IPL subset cross-check: **42/42 rows passed**. Derived-rate checks reported zero mismatches. Separately, the auction-list vs accepted Cricsheet IPL match-count audit has one unresolved discrepancy: Allah Mohammad Ghazanfar has 11 matches in the supplied 2026 exports but no accepted IPL 2026 Cricsheet row.

## Source coverage and retrieval blockers

The official Cricsheet archives were downloaded into `rebuild_workspace/cricsheet_zips`, CRC-checked and scanned for actual 2026 match dates before inclusion: ipl_male_json.zip: 74 matches, sma_male_json.zip: 133 matches, t20s_male_json.zip: 554 matches, bbl_male_json.zip: 27 matches, sat_male_json.zip: 23 matches, ilt_male_json.zip: 26 matches, cpl_male_json.zip: 38 matches, lpl_male_json.zip: 24 matches, ssm_male_json.zip: 23 matches, psl_male_json.zip: 43 matches, bpl_male_json.zip: 28 matches, mlc_male.zip: 0 matches, ntb_male.zip: 0 matches, hnd_male_json.zip: 34 matches. The five newly downloaded archives use the requested official filenames; MLC and T20 Blast passed integrity checks but contain no 2026 matches.

Official archive URLs are listed on the [Cricsheet downloads index](https://cricsheet.org/downloads/). SHA-256 hashes, CRC status, retrieval timestamps and 2026 match counts for the five new files are in `collection_logs/cricsheet_download_manifest.csv`.

V7 ran live through installed Microsoft Edge and saved raw pages, table CSVs, source status and a pagination audit. It collected 451 tables / 23505 rows across 20 successful league runs. Pagination audit: 451 tables had verified termination; 21 remain unverified because 80-row CricketWorld terminal pages had no next link. Four configured leagues had no source URL and two candidates returned no tables. Capped tables are flagged rather than treated as complete. Offline fixtures cover offset advancement, explicit next links and safe handling of blank player URLs. Stable profile IDs are duplicate-free within league/table leaderboards; same-name records without IDs remain separate rather than being guessed into one player. Existing sources do not support complete 2026 Test, ODI, Ranji, Vijay Hazare, Duleep, or Irani Cup coverage; full statistical completeness is not claimed.

## Missing values

Null counts in the consolidated master CSV (282 players):

- `bat_matches`: 53
- `bat_innings`: 69
- `bat_notOuts`: 81
- `bat_runs`: 69
- `bat_highScore`: 71
- `bat_average`: 92
- `bat_balls`: 71
- `bat_strikeRate`: 71
- `bat_hundreds`: 186
- `bat_fifties`: 141
- `bat_fours`: 71
- `bat_sixes`: 70
- `bat_ducks`: 198
- `bowl_innings`: 117
- `bowl_overs`: 107
- `bowl_runsConceded`: 107
- `bowl_wickets`: 107
- `bowl_average`: 115
- `bowl_economy`: 107
- `bowl_strikeRate`: 115
- `bowl_best`: 112
- `bowl_maidens`: 124
- `bowl_fourW`: 195
- `bowl_fiveW`: 199
- `field_catches`: 116
- `field_stumpings`: 116
- `field_runOuts`: 116

Null means unavailable from the captured sources or not derivable from available inputs; it is not zero. The detailed player-level fill rows remain in `ipl_2027_manual_fill_template.csv`.

## Change against the previous baseline

Compared with the latest validated baseline, source/player-competition rows changed from 3196 to 5729; accepted mappings changed from 249 to 408, and the candidate review queue changed from 265 to 382. Newly verified auction players: Aaryavir Sehwag, Ankit Dabas, Anshuman Hooda, Bevon Jacobs, Billy Stanlake, Blair Tickner, Connor Esterhuizen, Daryl Mitchell, Dian Forrester, Divansh Rawat, Duan Jansen, Dunith Wellalage, Eathan Bosch, Gerald Coetzee, Harsh Tyagi, Harvansh Pangalia, Hrithik Shokeen, Jake Fraser-McGurk, James Coles, Jason Smith, Jayden Seales, Kartik Siddhu, Keemo Paul, Kuldip Yadav, Kwena Maphaka, Maheesh Theekshana, Mahli Beardman, Matthew Fisher, Matthew Forde, Michael Bracewell, Mohit Ulva, Money Grewal, Naman Tiwari, Nathan Smith, Nqobani Mokoena, Ottneil Baartman, Rachin Ravindra, Rahul Tripathi, Riley Meredith, Rishabh Rajput, Rituraj Sharma, Rohan Rana, Roston Chase, Shai Hope, Shamar Joseph, Shamar Springer, Shikhar Mohan, Sineth Jayawardena, Sonny Baker, Sunil Kumar, Vijay Kumar, Vishal Nishad, Yash Dabas, Zak Foulkes. 2 baseline player assignments were removed after identity review: Allah Mohammad Ghazanfar, Vanshaj Sharma. Of 265 baseline ambiguous rows, 25 are now accepted and 182 remain ambiguous. Of 2682 baseline unmatched rows, 47 are now accepted, 45 moved to review, 2160 remain unmatched, and 430 no longer occur after source refresh/deduplication. Data-status counts changed from 138/40/104 to 205/25/52. Output row counts (batting/bowling/fielding/league history) changed from 223/177/135/249 to 365/294/257/408. Competition labels represented: 30. Alternate source identities remain in review until sufficient evidence is available.

The live build and corrected V7 rerun logs, archive retrieval manifest, raw state pages and pagination audit are preserved under `collection_logs/` and `rebuild_workspace/state_league_stats_v7/`. The reusable finalizer is `scripts/finalize_dataset.py`; the underlying collector and V7 scraper are in `rebuild_workspace/`.
