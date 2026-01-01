import test from "node:test";
import assert from "node:assert/strict";
import { heatIn, minutesIn, readRecipe } from "../dinner/plan/recipe.js";

const PASTA = `Lemon pasta
Ingredients
2 onions, finely chopped
3 cloves garlic, minced
500 g minced beef
200 g pasta
Method
1. Bring a large pan of water to the boil.
2. Fry the onions for 5 minutes, then stir in the garlic. Enjoy the smell.
3. Cook the pasta for 10–12 minutes.
4. Drain and toss with the onions.`;

test("times are read the way people write them", () => {
  const cases = {
    "for 20–25 minutes": [20, 25],
    "about 1 hour 30 minutes": [90, 90],
    "1½ hours": [90, 90],
    "half an hour": [30, 30],
    "30 to 45 secs": [0.5, 0.75],
    "a few minutes": [3, 3],
    "an hour": [60, 60],
    "2 or 3 mins": [2, 3],
    "a 10-minute rest": [10, 10],
    "leave overnight": [480, 600],
    "fry 1 minute on each side": [2, 2],
    "2-3 minutes per side": [4, 6],
  };
  for (const [words, minutes] of Object.entries(cases)) assert.deepEqual(minutesIn(words), minutes, words);
  assert.equal(minutesIn("add 2 cups of milk"), null);
});

test("oven heat is read in any scale", () => {
  assert.equal(heatIn("Preheat to 200°C (390°F)"), 200);
  assert.equal(heatIn("Bake at 350 F"), 175);
  assert.equal(heatIn("gas mark 4"), 185);
});

test("chopping hidden in the ingredient list becomes work", () => {
  const { steps } = readRecipe(PASTA);
  const hidden = steps.filter((step) => step.ready);
  assert.deepEqual(hidden.map((step) => step.actions[0]), [{ action: "chop", times: 2 }, { action: "mince", times: 3 }]);
  const frying = steps.find((step) => step.words.startsWith("Fry"));
  assert.ok(hidden.some((step) => frying.after.includes(step.id)));
});

test("no sentence of the method is lost and boiling needs no hands", () => {
  const { name, steps } = readRecipe(PASTA);
  assert.equal(name, "Lemon pasta");
  const said = steps.map((step) => step.words).join(" ");
  for (const words of ["Bring a large pan", "Enjoy the smell", "Drain and toss"]) assert.ok(said.includes(words));
  assert.equal(steps.find((step) => step.words.startsWith("Bring")).place, "burner");
  assert.equal(steps.find((step) => step.words.startsWith("Fry")).place, "hands");
});

test("text without a method is turned down", () => {
  assert.equal(readRecipe("\n\n"), null);
});