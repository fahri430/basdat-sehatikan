import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var sehatikanPostgresPool: Pool | undefined;
}

function sslEnabled() {
  return Boolean(process.env.NEON_DATABASE_URL) || process.env.PGSSL === "true" || process.env.PGSSLMODE === "require";
}

export function getPostgresPool() {
  const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("NEON_DATABASE_URL/DATABASE_URL belum dikonfigurasi.");
  if (!global.sehatikanPostgresPool) {
    global.sehatikanPostgresPool = new Pool({
      connectionString,
      ssl: sslEnabled() ? { rejectUnauthorized: false } : undefined,
      max: Number(process.env.PGPOOL_MAX || 10),
    });
  }
  return global.sehatikanPostgresPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
  return getPostgresPool().query<T>(text, values);
}

export async function withPostgresClient<T>(callback: (client: PoolClient) => Promise<T>) {
  const client = await getPostgresPool().connect();
  try { return await callback(client); } finally { client.release(); }
}
