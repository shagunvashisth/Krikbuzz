import { isIdle } from "./idle.js";
import { pool, getLastBall, toBall } from "./db.js";
import { applyDelivery, nextContext, isLegal } from "./scoring.js";

export const DEMO_ID = "demo";

const BATTERS = {
  1: ["A. Sharma", "R. Verma", "K. Singh", "P. Rao", "H. Patel", "J. Nair", "S. Iyer", "M. Das", "B. Kumar", "T. Roy", "N. Khan"],
  2: ["J. Smith", "D. Brown", "C. Taylor", "M. Wilson", "T. Clarke", "A. Cole", "S. Reid", "L. Hunt", "B. Ford", "R. Stone", "G. Webb"],
};
const BOWLERS = {
  1: ["Reid", "Cole", "Hunt", "Ford", "Stone"],
  2: ["Kumar", "Das", "Rao", "Roy", "Khan"],
};

export function randomDelivery(rand = Math.random) {
  const x = rand();
  if (x < 0.04) return { runsBat: 0, extraType: "wide", extraRuns: 1, wicket: false };
  if (x < 0.06) {
    return { runsBat: [0, 1, 4][Math.floor(rand() * 3)], extraType: "noball", extraRuns: 1, wicket: false };
  }
  const y = rand();
  if (y < 0.05) return { runsBat: 0, extraType: null, extraRuns: 0, wicket: true };
  let runsBat;
  if (y < 0.38) runsBat = 0;
  else if (y < 0.68) runsBat = 1;
  else if (y < 0.76) runsBat = 2;
  else if (y < 0.77) runsBat = 3;
  else if (y < 0.9) runsBat = 4;
  else runsBat = 6;
  return { runsBat, extraType: null, extraRuns: 0, wicket: false };
}

let last = null;           // aakhri saved ball (memory mein)
let chain = Promise.resolve();
let onBallHook = null;

async function bowlOne() {
  const ctx = nextContext(last);
  const d = randomDelivery();
  const after = applyDelivery(ctx.inn, d);
  const legal = isLegal(d.extraType);
  const overNo = Math.floor(ctx.inn.legalBalls / 6);
  const ballNo = (ctx.inn.legalBalls % 6) + (legal ? 1 : 0);
  const batter = BATTERS[ctx.innings][Math.min(ctx.inn.wickets, 10)];
  const bowler = BOWLERS[ctx.innings][overNo % 5];
  const seq = (last ? last.seq : 0) + 1;

  let row;
  try {
    const r = await pool.query(
      `INSERT INTO balls (match_id, seq, cycle, innings, over_no, ball_no, batter, bowler,
         runs_bat, extra_type, extra_runs, wicket, legal,
         innings_runs, innings_wickets, innings_legal, target)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [DEMO_ID, seq, ctx.cycle, ctx.innings, overNo, ballNo, batter, bowler,
       d.runsBat, d.extraType, d.extraRuns, d.wicket, legal,
       after.runs, after.wickets, after.legalBalls, ctx.target]
    );
    row = r.rows[0];
  } catch (e) {
    // koi aur instance (jaise local + Render) pehle likh chuka hai, to dobara sync karo
    if (e.code === "23505") {
      last = await getLastBall(DEMO_ID);
      return null;
    }
    throw e;
  }

  last = row;
  const ball = toBall(row);
  if (onBallHook) {
    try { onBallHook(ball); } catch (e) { console.error("onBall hook failed:", e.message); }
  }
  return ball;
}

// Ek-ek karke ball banao (ek saath do ball ek hi seq na le le)
export function bowl(count = 1) {
  const run = chain.then(async () => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const b = await bowlOne();
      if (b) out.push(b);
    }
    return out;
  });
  chain = run.catch(() => {});
  return run;
}

export async function startSimulator({ onBall } = {}) {
  onBallHook = onBall || null;
  await pool.query(
    `INSERT INTO matches (id, team_a, team_b) VALUES ($1, 'India', 'Australia')
     ON CONFLICT (id) DO NOTHING`,
    [DEMO_ID]
  );
  last = await getLastBall(DEMO_ID);
  setInterval(() => {
    if (isIdle()) return;
    bowl().catch((e) => console.error("tick failed:", e.message));
  }, 3000);
}