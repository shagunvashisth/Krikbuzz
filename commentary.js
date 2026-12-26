import { pool } from "./db.js";
import { broadcast } from "./hub.js";
import { askLLM } from "./llm.js";

let fans = 0;

// AI tabhi bulate hain jab koi fan dekh raha ho (free limit bachane ke liye)
export function watchFans(server) {
  server.on("upgrade", (req, socket) => {
    fans += 1;
    socket.once("close", () => (fans -= 1));
  });
}

function outcome(b) {
  if (b.wicket) return "wicket, the batter is out";
  if (b.extraType === "wide") return "wide ball";
  if (b.extraType === "noball") return "no ball";
  return ["dot ball, no run", "a single", "two runs", "three runs", "a boundary for four", "", "a huge six"][b.runs];
}

// Har ball par LLM call free limit mein nahi aata (din ki 28,800 balls).
// Isliye AI ek saath kai lines likhta hai, aur har ball apne data se unme se ek bharti hai.
const KINDS = [
  "wicket, the batter is out", "wide ball", "no ball", "dot ball, no run",
  "a single", "two runs", "three runs", "a boundary for four", "a huge six",
];
let pool_ = {};
let lastRefill = 0;

// AI line mein koi number (digit ya shabd) ho to use reject karte hain
const HAS_NUMBER =
  /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|century|first|second|third)\b/i;

async function refill() {
  if (fans === 0 || Date.now() - lastRefill < 15 * 60 * 1000) return;
  lastRefill = Date.now();
  const text = await askLLM(
    "You are a cricket commentator. Reply with JSON only: an object whose keys are exactly the given results, each with an array of 6 different short lively commentary lines. Each line must contain {bowler} and {batter}. Never mention numbers, scores, statistics or history, except that the key itself describes the result.",
    JSON.stringify(KINDS),
    20000
  );
  if (!text) return;
  const data = JSON.parse(text.replace(/```json|```/g, "").trim());
  for (const kind of KINDS) {
    // "four" aur "six" result ke naam hain, isliye un do shabdon ki chhoot
    const ok = (data[kind] || []).filter((l) => {
      if (typeof l !== "string" || l.length > 160) return false;
      const allowed = kind.endsWith("four") ? /\bfour\b/gi : kind.endsWith("six") ? /\bsix\b/gi : null;
      return !HAS_NUMBER.test(allowed ? l.replace(allowed, "") : l);
    });
    if (ok.length) pool_[kind] = ok;
  }
}

function lineFor(b) {
  const lines = pool_[outcome(b)];
  if (!lines) return `${b.bowler} to ${b.batter}: ${outcome(b)}.`;
  return lines[b.seq % lines.length].replaceAll("{bowler}", b.bowler).replaceAll("{batter}", b.batter);
}

// Ball turant jaati hai, LLM ka kabhi intezaar nahi hota
export function publishBall(ball) {
  ball.commentary = lineFor(ball);
  broadcast(ball.matchId, ball);
  pool
    .query("UPDATE balls SET commentary = $1 WHERE match_id = $2 AND seq = $3", [ball.commentary, ball.matchId, ball.seq])
    .catch((e) => console.error("commentary save failed:", e.message));
  refill().catch((e) => console.error("commentary refill failed:", e.message));
}
