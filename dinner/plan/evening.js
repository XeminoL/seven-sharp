import { drawTime, bell, makeDice } from "./chance.js";
import { SHARED_OVEN } from "./network.js";

export const isAhead = (job) => !job.hot && (job.place === "hands" || job.place === "wait");
export const isPrompt = (job) => job.promptBefore.length > 0;

export const orderOfWork = (network, plan) => {
  const order = network.jobs.map((job) => job.index);
  const depth = [];
  for (const job of network.jobs) depth[job.index] = 1 + Math.max(0, ...job.before.map((earlier) => depth[earlier]));
  return order.sort((a, b) => plan.start[a] - plan.start[b] || depth[a] - depth[b]);
};

const ovenTurns = (network, plan) => {
  const turns = new Map();
  for (const later of plan.sittings)
    for (const earlier of plan.sittings)
      if (earlier.to <= later.from && Math.abs(earlier.heat - later.heat) > SHARED_OVEN) {
        const lastOut = network.jobs.filter((job) => job.dish === earlier.dish && job.place === "oven").map((job) => job.index);
        for (const job of network.jobs)
          if (job.dish === later.dish && job.place === "oven") turns.set(job.index, [...(turns.get(job.index) ?? []), ...lastOut]);
      }
  return turns;
};

export const liveEvening = (network, plan, kitchen, lasting, cushion) => {
  const { jobs } = network;
  const order = plan.order ?? (plan.order = orderOfWork(network, plan));
  const turns = plan.turns ?? (plan.turns = ovenTurns(network, plan));
  const doors = Math.min(...plan.start) - cushion.prep - cushion.hot;
  const cooks = new Array(kitchen.cooks).fill(doors);
  const rings = new Array(kitchen.burners).fill(doors);
  const start = new Array(jobs.length);
  const end = new Array(jobs.length);
  const dishEnd = network.dishes.map(() => -Infinity);
  for (const index of order) {
    const job = jobs[index];
    let from = isAhead(job) || isPrompt(job) ? doors : plan.start[index] - cushion.hot;
    for (const earlier of job.before) from = Math.max(from, end[earlier]);
    for (const earlier of turns.get(index) ?? []) from = Math.max(from, end[earlier] ?? -Infinity);
    const lanes = job.place === "hands" ? cooks : job.place === "burner" ? rings : null;
    if (lanes) from = Math.max(from, lanes[plan.lane[index]]);
    start[index] = from;
    end[index] = from + lasting[index];
    if (lanes) lanes[plan.lane[index]] = end[index];
    dishEnd[job.dish] = Math.max(dishEnd[job.dish], end[index]);
  }
  return { start, end, dishEnd, ready: Math.max(...dishEnd), doors };
};

export const drawEvening = (network, pace, dice) => {
  const speed = Math.exp(pace.dayToDay * bell(dice));
  return network.jobs.map((job) => drawTime(job.times, dice) * (job.place === "hands" && !job.minutes ? speed : 1));
};

export const drawEvenings = (network, pace, count = 400, seed = 11) => {
  const dice = makeDice(seed);
  return Array.from({ length: count }, () => drawEvening(network, pace, dice));
};

export const chanceOnTime = (network, plan, kitchen, evenings, cushion) =>
  evenings.filter((lasting) => liveEvening(network, plan, kitchen, lasting, cushion).ready <= 0).length / evenings.length;

const leastPrep = (reached, most) => {
  if (reached(0)) return 0;
  if (!reached(most)) return null;
  let low = 0;
  let high = most;
  while (high - low > 30) {
    const middle = (low + high) / 2;
    if (reached(middle)) high = middle;
    else low = middle;
  }
  return high;
};

export const chooseCushion = (network, plan, kitchen, evenings, promise = 0.9, { longest = 3600, coolness = 2.5 } = {}) => {
  let best = null;
  for (let hot = 0; hot <= 1800; hot += 60) {
    if (best && hot * coolness > best.price) break;
    const prep = leastPrep((extra) => chanceOnTime(network, plan, kitchen, evenings, { prep: extra, hot }) >= promise, longest);
    if (prep === null) continue;
    const price = prep + hot * coolness;
    if (!best || price < best.price) best = { prep, hot, price };
  }
  return best ?? { prep: longest, hot: 1800, price: Infinity };
};