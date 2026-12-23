import { Router } from "express";
import { pool, getBallsSince, getLastBall, scoreOf } from "./db.js";
import { requireAuth, requireAdmin } from "./auth.js";
import { bowl, DEMO_ID } from "./simulator.js";

const router = Router();

const handle = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    console.error(e);
    res.status(500).json({ error: "server error" });
  });

async function describe(m) {
  const last = await getLastBall(m.id);
  return {
    id: m.id,
    teamA: m.team_a,
    teamB: m.team_b,
    status: m.status,
    latestSeq: last ? last.seq : 0,
    battingTeam: last ? (last.innings === 1 ? m.team_a : m.team_b) : null,
    score: last ? scoreOf(last) : null,
  };
}

router.get("/", handle(async (req, res) => {
  const r = await pool.query("SELECT * FROM matches ORDER BY id");
  const matches = await Promise.all(r.rows.map(describe));
  res.json({ matches });
}));

router.get("/:id", handle(async (req, res) => {
  const r = await pool.query("SELECT * FROM matches WHERE id = $1", [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: "match not found" });
  res.json(await describe(r.rows[0]));
}));

router.get("/:id/balls", handle(async (req, res) => {
  const since = req.query.since === undefined ? 0 : Number(req.query.since);
  if (!Number.isInteger(since) || since < 0) {
    return res.status(400).json({ error: "since must be a non-negative integer" });
  }
  const r = await pool.query("SELECT id FROM matches WHERE id = $1", [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: "match not found" });
  const balls = await getBallsSince(req.params.id, since, 5000);
  res.json({ balls });
}));

// Sirf admin: abhi turant kuch balls bowl karwao
router.post("/:id/simulate", requireAuth, requireAdmin, handle(async (req, res) => {
  if (req.params.id !== DEMO_ID) return res.status(404).json({ error: "match not found" });
  const n = Math.min(Math.max(parseInt(req.body?.balls ?? 1, 10) || 1, 1), 50);
  const balls = await bowl(n);
  res.json({ balls });
}));

export default router;