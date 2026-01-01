import { loadCooks } from "./cooks.js";
import { measurePace, middle, share } from "./measure.js";
import { planDinner } from "../dinner/plan/dinner.js";
import { liveEvening } from "../dinner/plan/evening.js";
import { layPlan } from "../dinner/plan/hands.js";
import { buildNetwork } from "../dinner/plan/network.js";
import { addUp, atOwnSpeed, tally } from "../dinner/plan/pace.js";
import { makeDice } from "../dinner/plan/chance.js";

const [size = 3, menus = 40, seed = 1] = process.argv.slice(2).map(Number);
const KITCHEN = { cooks: 1, burners: 4 };
const ALONE = /^(microwave|simmer|boil|bring|steep|rest|wait)|(simmer|boil|microwave).{0,60}(for \d|until)/i;
const TIME = /(\d+)(?:\s*(?:-|to)\s*(\d+))?\s*(min|sec)/;

const minutesIn = (words) => {
  const found = words.match(TIME);
  if (!found) return null;
  const unit = found[3] === "min" ? 1 : 1 / 60;
  return [found[1] * unit, (found[2] ?? found[1]) * unit];
};

const asCard = (recipe) => {
  const steps = [];
  const placed = new Set();
  while (placed.size < recipe.steps.length) {
    const step = recipe.steps.find(({ id, after }) => !placed.has(id) && after.every((earlier) => placed.has(earlier)));
    placed.add(step.id);
    const alone = ALONE.test(step.words);
    const minutes = minutesIn(step.words) ?? (alone ? [1, 3] : null);
    steps.push({ ...step, place: alone ? "wait" : "hands", minutes, actions: minutes ? [] : [{ action: step.verb, times: 1 }], prompt: [], ready: null });
  }
  return { name: recipe.name, keeps: 10, steps };
};

const pickMany = (list, count, dice) => {
  const left = [...list];
  return Array.from({ length: count }, () => left.splice(Math.floor(dice() * left.length), 1)[0]);
};

const realTimes = (network, person, dice) =>
  network.jobs.map(({ takes }) => {
    const own = takes.filter((take) => take.person === person);
    const from = own.length ? own : takes;
    return from[Math.floor(dice() * from.length)].lasted;
  });

const withPauses = (network, lasting, pause) => network.jobs.map((job, index) => lasting[index] + (job.place === "hands" ? pause : 0));

const countdownEach = (dishes, pace) => {
  const network = buildNetwork(dishes, pace);
  const start = new Array(network.jobs.length);
  let offset = 0;
  for (const dish of dishes) {
    const alone = layPlan(buildNetwork([dish], pace), KITCHEN, { tries: 100 });
    alone.start.forEach((at, index) => (start[offset + index] = at));
    offset += dish.steps.length;
  }
  return { network, plan: { start, lane: start.map(() => 0), sittings: [] } };
};

const cards = (cooks) => cooks.recipes.map(asCard);
const cooks = await loadCooks();
const dice = makeDice(seed);
const NONE = { prep: 0, hot: 0 };
const scores = { "each dish counted down alone": [], "one plan, no slack": [], "Seven Sharp": [], "Seven Sharp, third dinner": [] };

const cookOnce = (dinner, person, pause) => withPauses(dinner.network, realTimes(dinner.network, person, dice), pause);

const speedAfter = (dinners, pace, person, pause) =>
  Array.from({ length: dinners }, () => {
    const network = buildNetwork(pickMany(cards(cooks), size, dice), pace);
    return tally(network.jobs, cookOnce({ network }, person, pause));
  }).reduce(addUp);

const score = (name, person, evening) => {
  const first = Math.min(...evening.dishEnd);
  scores[name].push({ person, late: evening.ready / 60, wait: (evening.ready - first) / 60, took: (evening.ready - evening.start.reduce((a, b) => Math.min(a, b))) / 60 });
};

for (let person = 1; person <= 8; person++) {
  const pace = measurePace(cooks, person);
  const pause = middle(cooks.pauses.filter((gap) => gap.person === person).map((gap) => gap.pause));
  for (let menu = 0; menu < menus; menu++) {
    const dishes = pickMany(cards(cooks), size, dice);
    const dinner = planDinner(dishes, KITCHEN, pace);
    const lasting = cookOnce(dinner, person, pause);
    const apart = countdownEach(dishes, pace);
    score("each dish counted down alone", person, liveEvening(apart.network, apart.plan, KITCHEN, lasting, NONE));
    score("one plan, no slack", person, liveEvening(dinner.network, dinner.plan, KITCHEN, lasting, NONE));
    score("Seven Sharp", person, liveEvening(dinner.network, dinner.plan, KITCHEN, lasting, dinner.cushion));
    const known = planDinner(dishes, KITCHEN, atOwnSpeed(pace, speedAfter(2, pace, person, pause)));
    score("Seven Sharp, third dinner", person, liveEvening(known.network, known.plan, KITCHEN, lasting, known.cushion));
  }
}

console.log(`${size} dishes, ${menus * 8} dinners, 8 cooks each timed by the other seven`);
for (const [name, dinners] of Object.entries(scores)) {
  const pick = (what, part) => share(dinners.map((dinner) => dinner[what]), part).toFixed(1).padStart(6);
  const onTime = dinners.filter(({ late }) => late <= 0).length / dinners.length;
  const nearly = dinners.filter(({ late }) => late <= 5).length / dinners.length;
  console.log(
    name.padEnd(30),
    `on time ${(100 * onTime).toFixed(0)}%  within 5 min ${(100 * nearly).toFixed(0)}%  late by${pick("late", 0.5)}${pick("late", 0.9)}  first dish waits${pick("wait", 0.5)}${pick("wait", 0.9)}  took${pick("took", 0.5)}`,
  );
}

const byCook = (name) =>
  Array.from({ length: 8 }, (_, index) => {
    const dinners = scores[name].filter(({ person }) => person === index + 1);
    return `${Math.round((100 * dinners.filter(({ late }) => late <= 0).length) / dinners.length)}%`;
  }).join(" ");
for (const name of ["Seven Sharp", "Seven Sharp, third dinner"]) console.log(`${name}, on time cook by cook: ${byCook(name)}`);