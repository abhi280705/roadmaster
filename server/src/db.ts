import pg from "pg";
import dotenv from "dotenv";
dotenv.config({ path: "../.env" });
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined
});
export async function query<T extends pg.QueryResultRow = any>(sql: string, params: any[] = []) {
  return pool.query<T>(sql, params);
}
