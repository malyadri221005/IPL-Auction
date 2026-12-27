import { resolveSafeTestDatabaseUrl } from './test-db-url';

const { url } = resolveSafeTestDatabaseUrl();
process.env.DATABASE_URL = url;
