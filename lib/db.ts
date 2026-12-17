import { Pool, PoolClient } from 'pg';
const g = globalThis as unknown as { pool?: Pool };
export const pool = g.pool ??= new Pool({ connectionString: process.env.DATABASE_URL });
export const q = async (sql: string, p: unknown[] = []) => (await pool.query(sql, p)).rows;
export async function tx<T>(fn: (c: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback'); throw e; }
  finally { c.release(); }
}
