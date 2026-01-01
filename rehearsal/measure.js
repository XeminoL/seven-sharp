const LISTED = ["add", "chop", "crack", "cut", "drain", "grate", "measure", "mince", "mix", "peel", "place", "pour", "rinse", "roll", "season", "slice", "spread", "stir", "transfer", "whisk"];
const NUMBERS = { one: 1, two: 2, three: 3, four: 4 };
const COUNTED = new Set(["peel", "crack"]);
const TIMED = /\d+\s*(?:min|sec)/;

const sorted = (values) => [...values].sort((a, b) => a - b);
export const share = (values, part) => sorted(values)[Math.min(values.length - 1, Math.floor(part * values.length))];
export const middle = (values) => share(values, 0.5);
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const scatter = (values) => Math.sqrt(average(values.map((value) => (value - average(values)) ** 2)));

const countIn = (words) => {
  const found = words.match(/\b(\d+|one|two|three|four)\b(?!\s*\/)/i);
  return found ? NUMBERS[found[1].toLowerCase()] ?? Number(found[1]) : 1;
};

const verbOf = (words) => words.toLowerCase().match(/[a-z]+/)[0];

const secondsPerAction = (steps) => {
  const seen = new Map();
  for (const { words, takes } of steps) {
    if (TIMED.test(words)) continue;
    const verb = verbOf(words);
    const times = COUNTED.has(verb) ? countIn(words) : 1;
    if (!seen.has(verb)) seen.set(verb, []);
    seen.get(verb).push(middle(takes.map((take) => take.lasted)) / times);
  }
  const seconds = Object.fromEntries(LISTED.map((verb) => [verb, Math.round(middle(seen.get(verb) ?? seen.get("chop")))]));
  seconds.other = Math.round(middle([...seen.values()].flat()));
  return seconds;
};

const ratios = (steps) =>
  steps
    .filter(({ takes }) => takes.length >= 5)
    .flatMap(({ takes }) => {
      const usual = average(takes.map((take) => Math.log(take.lasted)));
      return takes.map((take) => ({ session: take.session, off: Math.log(take.lasted) - usual }));
    });

const dayToDay = (offs) => {
  const sessions = Map.groupBy(offs, ({ session }) => session);
  const means = [...sessions.values()].filter((list) => list.length >= 6).map((list) => average(list.map(({ off }) => off)));
  return { spread: scatter(means), of: new Map([...sessions].map(([session, list]) => [session, average(list.map(({ off }) => off))])) };
};

export const measurePace = ({ steps, pauses }, leaveOut = null) => {
  const kept = steps
    .map(({ words, takes }) => ({ words, takes: takes.filter((take) => take.person !== leaveOut) }))
    .filter(({ takes }) => takes.length);
  const offs = ratios(kept);
  const days = dayToDay(offs);
  const within = offs.map(({ session, off }) => Math.exp(off - days.of.get(session)));
  const mode = Math.exp(-(scatter(within.map(Math.log)) ** 2));
  return {
    seconds: secondsPerAction(kept),
    spread: [share(within, 0.01), mode, share(within, 0.99)].map((value) => Number(value.toFixed(2))),
    dayToDay: Number(days.spread.toFixed(2)),
    between: Math.round(average(pauses.filter((gap) => gap.person !== leaveOut).map((gap) => gap.pause))),
  };
};