import { NextResponse } from 'next/server';
import { getAllDatasetConfigStatuses, AUCTION_DATASET_REGISTRY } from '@/lib/datasets';

export const dynamic = 'force-dynamic';

/**
 * Read-only metadata endpoint exposing the four strictly isolated auction
 * datasets and their non-sensitive configuration status. Never exposes credentials.
 */
export async function GET() {
  const statuses = getAllDatasetConfigStatuses();
  return NextResponse.json({
    success: true,
    datasets: statuses.map((s) => ({
      ...s,
      schemaPath: AUCTION_DATASET_REGISTRY[s.key].schemaPath,
      sqlPath: AUCTION_DATASET_REGISTRY[s.key].sqlPath,
      description: AUCTION_DATASET_REGISTRY[s.key].description,
    })),
    isolationPolicy: {
      separateDatabases: true,
      noPrimaryDatabaseFallback: true,
      miniAndMega2027StrictlySeparated: true,
    },
    checkedAt: new Date().toISOString(),
  });
}
