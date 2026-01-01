import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readCards } from "../dinner/plan/cards.js";
import { planDinner } from "../dinner/plan/dinner.js";
import { makeDice } from "../dinner/plan/chance.js";
import { SHARED_OVEN } from "../dinner/plan/network.js";
import { atOwnSpeed, tally } from "../dinner/plan/pace.js";
import { applyDeal, readyThings, weighOffers } from "../dinner/plan/bargain.js";

const shelf = (name) => readFileSync(new URL(`../dinner/shelf/${name}`, import.meta.url), "utf8");
const dishes = readCards(shelf("cards.txt"));
const pace = JSON.parse(shelf("pace.json"));
const HAIR = 1e-6;
const named = (...names) => names.map((name) => dishes.find((dish) => dish.name === name));

const someMenu = (dice) => {
  const left = [...dishes];
  return Array.from({ length: 1 + Math.floor(dice() * 5) }, () => left.splice(Math.floor(dice() * left.length), 1)[0]);
};

const mostAtOnce = (spans) => {
  const turns = spans.flatMap(([from, to]) => [[from + HAIR, 1], [to - HAIR, -1]]).sort((a, b) => a[0] - b[0]);
  let now = 0;
  return turns.reduce((most, [, change]) => Math.max(most, (now += change)), 0);
};

const checkEvening = ({ network, plan, kitchen }, { start, end }) => {
  const spans = (place) => network.jobs.filter((job) => job.place === place).map((job) => [start[job.index], end[job.index]]);
  assert.ok(mostAtOnce(spans("hands")) <= kitchen.cooks, "too many jobs for these hands");
  assert.ok(mostAtOnce(spans("burner")) <= kitchen.burners, "too many pans");
  for (const job of network.jobs) for (const earlier of job.before) assert.ok(start[job.index] >= end[earlier] - HAIR, `${job.words} began too soon`);
  const baking = network.jobs.filter((job) => job.place === "oven");
  for (const one of baking)
    for (const other of baking)
      if (Math.abs(one.heat - other.heat) > SHARED_OVEN)
        assert.ok(end[one.index] <= start[other.index] + HAIR || end[other.index] <= start[one.index] + HAIR, "two heats in one oven");
};

test("500 random menus never ask for more hands, pans or ovens than there are", () => {
  const dice = makeDice(500);
  for (let menu = 0; menu < 500; menu++) {
    const kitchen = { cooks: 1 + Math.floor(dice() * 2), burners: 1 + Math.floor(dice() * 4) };
    const dinner = planDinner(someMenu(dice), kitchen, pace, { tries: 60, evenings: 20 });
    const end = dinner.plan.start.map((from, index) => from + dinner.network.jobs[index].usual);
    checkEvening(dinner, { start: dinner.plan.start, end });
    checkEvening(dinner, dinner.usual);
    assert.ok(dinner.usual.ready <= HAIR);
  }
});

test("a promise of nine in ten holds in fresh evenings", async () => {
  const { chanceOnTime, drawEvenings } = await import("../dinner/plan/evening.js");
  const dinner = planDinner(named("Spaghetti", "Meatballs in tomato sauce", "Garlic bread"), { cooks: 1, burners: 4 }, pace);
  const fresh = drawEvenings(dinner.network, pace, 3000, 99);
  const kept = chanceOnTime(dinner.network, dinner.plan, dinner.kitchen, fresh, dinner.cushion);
  assert.ok(kept > 0.86 && kept < 0.95, `kept ${kept}`);
});

test("the oven is heated once when two dishes can share it", () => {
  const { network } = planDinner(named("Roast chicken", "Roast potatoes"), { cooks: 1, burners: 4 }, pace);
  assert.equal(network.jobs.filter((job) => job.words.startsWith("Heat the oven")).length, 1);
});

test("the same menu gives the same plan", () => {
  const menu = named("Steamed rice", "Beef stir-fry");
  const once = planDinner(menu, { cooks: 1, burners: 4 }, pace);
  const again = planDinner(menu, { cooks: 1, burners: 4 }, pace);
  assert.deepEqual(once.plan.start, again.plan.start);
});

test("everything that can be bought ready leaves a dish that still works", () => {
  for (const dish of dishes)
    for (const { thing } of readyThings([dish])) {
      const [lighter] = applyDeal([dish], [{ dish: dish.name, thing }]);
      assert.ok(lighter.steps.length >= 1);
      const known = new Set(lighter.steps.map((step) => step.id));
      for (const step of lighter.steps) for (const id of step.after) assert.ok(known.has(id), `${dish.name} lost ${id}`);
    }
});

test("no offer makes dinner later", () => {
  const menu = named("Roast chicken", "Roast potatoes", "Onion gravy");
  const kitchen = { cooks: 1, burners: 4 };
  const { needs } = planDinner(menu, kitchen, pace);
  const offers = [...weighOffers(menu, kitchen, pace, [], needs)];
  assert.equal(offers.length, 1 + 2 + 3);
  assert.ok(offers.every((offer) => offer.saves >= 0));
  assert.ok(offers.some((offer) => offer.kind === "drop" && offer.saves > 600));
});

test("a slow cook is told to start earlier next time and an average one is not", () => {
  const menu = named("Meatballs in tomato sauce", "Green salad");
  const kitchen = { cooks: 1, burners: 4 };
  const first = planDinner(menu, kitchen, pace);
  const startAfter = (slower) => planDinner(menu, kitchen, atOwnSpeed(pace, tally(first.network.jobs, first.network.jobs.map((job) => job.usual * slower)))).needs;
  assert.ok(Math.abs(startAfter(1) - first.needs) < 1);
  assert.ok(startAfter(1.5) > first.needs + 180);
});