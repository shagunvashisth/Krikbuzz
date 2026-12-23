import pg from "pg";
import "dotenv/config";

// channel_binding hata dete hain, pg library isse support nahi karti
const url = (process.env.DATABASE_URL || "").replace(/&channel_binding=[^&]*/, "");

export const pool = new pg.Pool({ connectionString: url });

// server start hote hi table bana deta hai (pehle se hai to kuch nahi karta)
export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      email         TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name          TEXT NOT NULL,
      role          TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin')),
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}