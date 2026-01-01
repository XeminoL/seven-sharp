import { expected, threeTimes } from "./pace.js";

const isHeat = (step) => step.place === "burner" || step.place === "oven" || (step.place === "hands" && Boolean(step.minutes));

const markHot = (jobs) => {
  for (const job of jobs) job.hot = isHeat(job) || job.before.some((earlier) => jobs[earlier].hot);
};

export const SHARED_OVEN = 20;

const warmsOven = (step) => step.place === "oven" && step.after.length === 0;

const shareOven = (dishes) => {
  const warmed = [];
  return dishes.map((dish, index) => {
    const warming = dish.steps.find(warmsOven);
    if (!warming) return dish;
    const already = warmed.find(({ heat }) => Math.abs(heat - warming.heat) <= SHARED_OVEN);
    if (!already) {
      warmed.push({ heat: warming.heat, dish: index, id: warming.id });
      return dish;
    }
    const steps = dish.steps
      .filter((step) => step !== warming)
      .map((step) => ({ ...step, oven: step.after.includes(warming.id) ? already : null, after: step.after.filter((id) => id !== warming.id) }));
    return { ...dish, steps };
  });
};

const dishJobs = (dish, dishIndex, offset, pace) => {
  const place = new Map(dish.steps.map((step, index) => [step.id, offset + index]));
  return dish.steps.map((step, index) => {
    const times = threeTimes(step, pace);
    return {
      ...step,
      index: offset + index,
      dish: dishIndex,
      times,
      usual: expected(times),
      before: step.after.map((id) => place.get(id)),
      promptBefore: step.prompt.map((id) => place.get(id)),
      next: [],
    };
  });
};

export const buildNetwork = (dishes, pace) => {
  const jobs = [];
  shareOven(dishes).forEach((dish, index) => jobs.push(...dishJobs(dish, index, jobs.length, pace)));
  for (const job of jobs)
    if (job.oven) job.before.push(jobs.find((other) => other.dish === job.oven.dish && other.id === job.oven.id).index);
  for (const job of jobs) for (const earlier of job.before) jobs[earlier].next.push(job.index);
  markHot(jobs);
  return { dishes, jobs };
};

export const longestLeadIn = ({ jobs }) => {
  const lead = new Array(jobs.length).fill(0);
  for (const job of jobs) lead[job.index] = job.usual + Math.max(0, ...job.before.map((earlier) => lead[earlier]));
  return lead;
};