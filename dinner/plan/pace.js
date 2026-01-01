const STATED = { low: 0.95, high: 1.1, late: 60 };

export const threeTimes = (step, pace) => {
  if (step.minutes) {
    const [low, high] = step.minutes;
    return { low: low * 60 * STATED.low, likely: (low + high) * 30, high: high * 60 * STATED.high + STATED.late };
  }
  const usual = step.actions.reduce((sum, { action, times }) => sum + times * (pace.seconds[action] ?? pace.seconds.other), 0);
  const [low, likely, high] = pace.spread;
  return { low: usual * low + pace.between, likely: usual * likely + pace.between, high: usual * high + pace.between };
};

export const expected = ({ low, likely, high }) => (low + 4 * likely + high) / 6;

export const deviation = ({ low, high }) => (high - low) / 6;

const TRUST_AFTER = 12;

export const atOwnSpeed = (pace, { steps, planned, spent }) => {
  const factor = steps ? (spent / planned) ** (steps / (steps + TRUST_AFTER)) : 1;
  return { ...pace, seconds: Object.fromEntries(Object.entries(pace.seconds).map(([action, seconds]) => [action, seconds * factor])) };
};

export const tally = (jobs, lasting) => {
  const own = jobs.filter((job) => job.place === "hands" && !job.minutes);
  return { steps: own.length, planned: own.reduce((sum, job) => sum + job.usual, 0), spent: own.reduce((sum, job) => sum + lasting[job.index], 0) };
};

export const addUp = (a, b) => ({ steps: a.steps + b.steps, planned: a.planned + b.planned, spent: a.spent + b.spent });