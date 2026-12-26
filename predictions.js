import { Router } from "express";
import { pool, getLastBall } from "./db.js";
import { requireAuth } from "./auth.js";
import { nextContext } from "./scoring.js";

const router = Router();
const BUCKETS = ["0-5", "6-10", "11+"];
const OVERS_PER_INNINGS = 20;

const handle = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    console.error(e);
    res.status(500).json({ error: "server error" });
  });

async function matchExists(id) {
  const r = await pool.query("SELECT 1 FROM matches WHERE id = $1", [id]);
  return r.rowCount > 0;
}

// Wo pehla over jo abhi shuru nahi hua (over 0 se ginte hain, feed ki tarah)
function nextOpenOver(last) {
  const ctx = nextContext(last);
  let { cycle, innings } = ctx;
  let over = Math.floor(ctx.inn.legalBalls / 6);

  const started =
    last && last.cycle === cycle && last.innings === innings && last.over_no === over;
  if (started) over += 1;

  if (over >= OVERS_PER_INNINGS) {
    over = 0;
    if (innings === 1) innings = 2;
    else {
      innings = 1;
      cycle += 1;
    }
  }
  return { cycle, innings, over };
}

router.get("/:id/predictions/next", handle(async (req, res) => {
  if (!(await matchExists(req.params.id))) {
    return res.status(404).json({ error: "match not found" });
  }
  const { innings, over } = nextOpenOver(await getLastBall(req.params.id));
  res.json({ innings, over, buckets: BUCKETS });
}));

router.post("/:id/predictions", requireAuth, handle(async (req, res) => {
  const { innings, over, bucket } = req.body || {};
  if (!Number.isInteger(innings) || !Number.isInteger(over) || !BUCKETS.includes(bucket)) {
    return res.status(400).json({ error: "innings, over and bucket (0-5, 6-10, 11+) are required" });
  }
  const matchId = req.params.id;
  if (!(await matchExists(matchId))) {
    return res.status(404).json({ error: "match not found" });
  }

  const open = nextOpenOver(await getLastBall(matchId));
  if (innings !== open.innings || over !== open.over) {
    return res.status(409).json({ error: "predictions are open only for the next over", open });
  }

  try {
    // NOT EXISTS: over ki pehli ball aa chuki ho to insert hi nahi hoga (lock)
    const r = await pool.query(
      `INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket)
       SELECT $1::int, $2::text, $3::int, $4::int, $5::int, $6::text
       WHERE NOT EXISTS (
         SELECT 1 FROM balls
         WHERE match_id = $2::text AND cycle = $3::int AND innings = $4::int AND over_no = $5::int
       )
       RETURNING id`,
      [req.user.id, matchId, open.cycle, innings, over, bucket]
    );
    if (!r.rows[0]) return res.status(409).json({ error: "this over has already started" });
    res.status(201).json({ id: r.rows[0].id, innings, over, bucket });
  } catch (e) {
    // UNIQUE constraint: ek fan, ek over, ek prediction
    if (e.code === "23505") {
      return res.status(409).json({ error: "you already predicted this over" });
    }
    throw e;
  }
}));

// Points har baar saved balls se nikalte hain, isliye do baar score hone ka dar nahi
router.get("/:id/leaderboard", handle(async (req, res) => {
  const matchId = req.params.id;
  if (!(await matchExists(matchId))) {
    return res.status(404).json({ error: "match not found" });
  }
  const r = await pool.query(
    `WITH latest AS (
       SELECT MAX(seq) AS seq FROM balls WHERE match_id = $1
     ),
     overs AS (
       SELECT cycle, innings, over_no, SUM(runs_bat + extra_runs) AS runs
       FROM balls
       WHERE match_id = $1
         AND (cycle, innings, over_no) IN
             (SELECT cycle, innings, over_no FROM predictions WHERE match_id = $1)
       GROUP BY cycle, innings, over_no
       -- over poora: 6 legal ball, ya uske baad koi aur ball aa chuki
       HAVING COUNT(*) FILTER (WHERE legal) >= 6
           OR MAX(seq) < (SELECT seq FROM latest)
     ),
     scored AS (
       SELECT p.user_id,
         ABS(
           CASE p.bucket WHEN '0-5' THEN 0 WHEN '6-10' THEN 1 ELSE 2 END -
           CASE WHEN o.runs <= 5 THEN 0 WHEN o.runs <= 10 THEN 1 ELSE 2 END
         ) AS diff
       FROM predictions p
       JOIN overs o USING (cycle, innings, over_no)
       WHERE p.match_id = $1
     )
     SELECT u.id AS "userId", u.name,
       SUM(CASE s.diff WHEN 0 THEN 10 WHEN 1 THEN 3 ELSE 0 END)::int AS points,
       (COUNT(*) FILTER (WHERE s.diff = 0))::int AS correct,
       COUNT(*)::int AS predictions
     FROM scored s
     JOIN users u ON u.id = s.user_id
     GROUP BY u.id, u.name
     ORDER BY points DESC, correct DESC, u.id
     LIMIT 50`,
    [matchId]
  );
  res.json({ leaderboard: r.rows.map((row, i) => ({ rank: i + 1, ...row })) });
}));

export default router;