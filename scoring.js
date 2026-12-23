const MAX_BALLS = 120;
const MAX_WICKETS = 10;

export const emptyInnings = () => ({ runs: 0, wickets: 0, legalBalls: 0 });

// wide aur no-ball legal ball nahi hote
export function isLegal(extraType) {
  return extraType !== "wide" && extraType !== "noball";
}

export function applyDelivery(inn, d) {
  return {
    runs: inn.runs + d.runsBat + d.extraRuns,
    wickets: inn.wickets + (d.wicket ? 1 : 0),
    legalBalls: inn.legalBalls + (isLegal(d.extraType) ? 1 : 0),
  };
}

export function formatOvers(legalBalls) {
  return Math.floor(legalBalls / 6) + "." + (legalBalls % 6);
}

export function runRate(runs, legalBalls) {
  if (legalBalls === 0) return 0;
  return Math.round(((runs * 6) / legalBalls) * 100) / 100;
}

export function inningsFinished(inn, innings, target) {
  if (inn.wickets >= MAX_WICKETS || inn.legalBalls >= MAX_BALLS) return true;
  return innings === 2 && target != null && inn.runs >= target;
}

// Aakhri saved ball dekhkar batata hai ki agli ball kahan jaayegi
export function nextContext(last) {
  if (!last) return { cycle: 1, innings: 1, inn: emptyInnings(), target: null };
  const inn = {
    runs: last.innings_runs,
    wickets: last.innings_wickets,
    legalBalls: last.innings_legal,
  };
  if (!inningsFinished(inn, last.innings, last.target)) {
    return { cycle: last.cycle, innings: last.innings, inn, target: last.target };
  }
  if (last.innings === 1) {
    return { cycle: last.cycle, innings: 2, inn: emptyInnings(), target: inn.runs + 1 };
  }
  return { cycle: last.cycle + 1, innings: 1, inn: emptyInnings(), target: null };
}