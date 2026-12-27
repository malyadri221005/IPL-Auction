# Database Notes — `ipl_2026_mega_auction`

- Env variable: `IPL_2026_MEGA_DATABASE_URL`
- Expected database: `ipl_2026_mega_auction`
- Schema: `data/01_IPL_2026_MEGA_AUCTION/database/schema.prisma`
- SQL setup: `data/01_IPL_2026_MEGA_AUCTION/database/001_schema.sql`

To keep `ipl_auction` untouched, this database is isolated and never falls back to `DATABASE_URL`.
