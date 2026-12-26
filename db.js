import pg from "pg";
import "dotenv/config";
import { formatOvers, runRate } from "./scoring.js";

const url = (process.env.DATABASE_URL || "").replace(/&channel_binding=[^&]*/, "");

export const pool = new pg.Pool({ connectionString: url });

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      email         TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name          TEXT NOT NULL,
      role          TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin')),
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS matches (
      id      TEXT PRIMARY KEY,
      team_a  TEXT NOT NULL,
      team_b  TEXT NOT NULL,
      status  TEXT NOT NULL DEFAULT 'live'
    );

    CREATE TABLE IF NOT EXISTS balls (
      match_id        TEXT NOT NULL REFERENCES matches(id),
      seq             INTEGER NOT NULL,
      cycle           INTEGER NOT NULL,
      innings         INTEGER NOT NULL,
      over_no         INTEGER NOT NULL,
      ball_no         INTEGER NOT NULL,
      batter          TEXT NOT NULL,
      bowler          TEXT NOT NULL,
      runs_bat        INTEGER NOT NULL DEFAULT 0,
      extra_type      TEXT,
      extra_runs      INTEGER NOT NULL DEFAULT 0,
      wicket          BOOLEAN NOT NULL DEFAULT false,
      legal           BOOLEAN NOT NULL,
      innings_runs    INTEGER NOT NULL,
      innings_wickets INTEGER NOT NULL,
      innings_legal   INTEGER NOT NULL,
      target          INTEGER,
      commentary      TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (match_id, seq)
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id),
      match_id   TEXT NOT NULL REFERENCES matches(id),
      cycle      INTEGER NOT NULL,
      innings    INTEGER NOT NULL,
      over_no    INTEGER NOT NULL,
      bucket     TEXT NOT NULL CHECK (bucket IN ('0-5','6-10','11+')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (user_id, match_id, cycle, innings, over_no)
    );
  `);
}

export function scoreOf(row) {
  return {
    innings: row.innings,
    runs: row.innings_runs,
    wickets: row.innings_wickets,
    overs: formatOvers(row.innings_legal),
    runRate: runRate(row.innings_runs, row.innings_legal),
    target: row.target,
  };
}

export function toBall(row) {
  return {
    type: "ball",
    matchId: row.match_id,
    seq: row.seq,
    cycle: row.cycle,
    innings: row.innings,
    over: row.over_no,
    ball: row.ball_no,
    batter: row.batter,
    bowler: row.bowler,
    runs: row.runs_bat,
    extraType: row.extra_type,
    extraRuns: row.extra_runs,
    totalRuns: row.runs_bat + row.extra_runs,
    wicket: row.wicket,
    legal: row.legal,
    commentary: row.commentary,
    score: scoreOf(row),
  };
}

export async function getLastBall(matchId) {
  const r = await pool.query(
    "SELECT * FROM balls WHERE match_id = $1 ORDER BY seq DESC LIMIT 1",
    [matchId]
  );
  return r.rows[0] || null;
}

export async function getBallsSince(matchId, since, limit = 500) {
  const r = await pool.query(
    "SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC LIMIT $3",
    [matchId, since, limit]
  );
  return r.rows.map(toBall);
}