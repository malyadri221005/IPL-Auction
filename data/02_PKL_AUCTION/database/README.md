# Database Notes — `pkl_auction`

- Env variable: `PKL_AUCTION_DATABASE_URL`
- Expected database: `pkl_auction`
- Schema: `data/02_PKL_AUCTION/database/schema.prisma`
- SQL setup: `data/02_PKL_AUCTION/database/001_schema.sql`

Strictly isolated from all IPL databases; never falls back to `DATABASE_URL`.
