import { longestLeadIn, SHARED_OVEN } from "./network.js";
import { makeDice } from "./chance.js";

const TRIES = 700;
const COST = { spoiled: 3, stalled: 2, waiting: 0.15 };

const latestGap = (busy, length, limit) => {
  let end = limit;
  for (const [from, to] of busy) {
    if (end - length >= to) break;
    if (end > from) end = Math.min(end, from);
  }
  return end;
};

const book = (busy, from, to) => {
  const at = busy.findIndex((slot) => slot[1] <= from);
  busy.splice(at < 0 ? busy.length : at, 0, [from, to]);
};

const latestLane = (lanes, length, limit) => {
  let best = 0;
  let bestEnd = -Infinity;
  lanes.forEach((busy, lane) => {
    const end = latestGap(busy, length, limit);
    if (end > bestEnd) [best, bestEnd] = [lane, end];
  });
  return { lane: best, end: bestEnd };
};

const ovenLimit = (sittings, job, limit) => {
  let end = limit;
  for (const sitting of sittings) {
    if (sitting.dish === job.dish || Math.abs(sitting.heat - job.heat) <= SHARED_OVEN) continue;
    if (end > sitting.from) end = Math.min(end, sitting.from);
  }
  return end;
};

const extendSitting = (sittings, job, from, to) => {
  const own = sittings.find((sitting) => sitting.dish === job.dish);
  if (own) own.from = Math.min(own.from, from);
  else sittings.push({ dish: job.dish, heat: job.heat, from, to });
};

const layBackwards = (network, kitchen, rank) => {
  const { jobs, dishes } = network;
  const cooks = Array.from({ length: kitchen.cooks }, () => []);
  const rings = Array.from({ length: kitchen.burners }, () => []);
  const sittings = [];
  const waiting = jobs.map((job) => job.next.length);
  const open = jobs.filter((job) => !job.next.length).map((job) => job.index);
  const start = new Array(jobs.length);
  const lane = new Array(jobs.length).fill(-1);
  const dishEnd = dishes.map(() => -Infinity);
  let stalled = 0;

  while (open.length) {
    let pick = 0;
    for (let i = 1; i < open.length; i++) if (rank[open[i]] > rank[open[pick]]) pick = i;
    const job = jobs[open.splice(pick, 1)[0]];
    let end = 0;
    for (const later of job.next) end = Math.min(end, start[later]);
    const wanted = end;
    if (job.place === "hands") ({ lane: lane[job.index], end } = latestLane(cooks, job.usual, end));
    if (job.place === "burner") ({ lane: lane[job.index], end } = latestLane(rings, job.usual, end));
    if (job.place === "oven") end = ovenLimit(sittings, job, end);
    const from = end - job.usual;
    start[job.index] = from;
    if (job.place === "hands") book(cooks[lane[job.index]], from, end);
    if (job.place === "burner") book(rings[lane[job.index]], from, end);
    if (job.place === "oven") extendSitting(sittings, job, from, end);
    if (job.next.some((later) => jobs[later].promptBefore.includes(job.index))) stalled += wanted - end;
    dishEnd[job.dish] = Math.max(dishEnd[job.dish], end);
    for (const earlier of job.before) if (--waiting[earlier] === 0) open.push(earlier);
  }
  return { start, lane, dishEnd, stalled, sittings };
};

const priceOf = (network, laid) => {
  const spoiled = laid.dishEnd.reduce((sum, end, dish) => sum + Math.max(0, -end - network.dishes[dish].keeps * 60), 0);
  const waiting = laid.dishEnd.reduce((sum, end, dish) => sum - end / Math.sqrt(network.dishes[dish].keeps), 0);
  return -Math.min(...laid.start) + COST.spoiled * spoiled + COST.stalled * laid.stalled + COST.waiting * waiting;
};

export const layPlan = (network, kitchen, { tries = TRIES, seed = 7, from = null } = {}) => {
  const dice = makeDice(seed);
  let rank = from ?? longestLeadIn(network);
  const reach = Math.max(...rank, 1);
  let best = layBackwards(network, kitchen, rank);
  let price = priceOf(network, best);
  for (let attempt = 0; attempt < tries; attempt++) {
    const trial = rank.slice();
    const moves = 1 + Math.floor(dice() * 3);
    for (let move = 0; move < moves; move++) trial[Math.floor(dice() * trial.length)] = dice() * reach * 1.2;
    const laid = layBackwards(network, kitchen, trial);
    const cost = priceOf(network, laid);
    if (cost <= price) [rank, best, price] = [trial, laid, cost];
  }
  return { ...best, rank, price, length: -Math.min(...best.start) };
};