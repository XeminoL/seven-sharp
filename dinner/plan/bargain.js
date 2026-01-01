import { planDinner } from "./dinner.js";

export const readyThings = (dishes) =>
  dishes.flatMap((dish, index) => [...new Set(dish.steps.map((step) => step.ready).filter(Boolean))].map((thing) => ({ dish: index, thing })));

const without = (dish, bought) => {
  if (!bought.length) return dish;
  const gone = new Map(dish.steps.filter((step) => bought.includes(step.ready)).map((step) => [step.id, step.after]));
  const through = (ids) => [...new Set(ids.flatMap((id) => (gone.has(id) ? through(gone.get(id)) : [id])))];
  const steps = dish.steps
    .filter((step) => !gone.has(step.id))
    .map((step) => ({ ...step, after: through(step.after), prompt: step.prompt.filter((id) => !gone.has(id)) }));
  return steps.length ? { ...dish, steps } : { ...dish, steps: [{ ...dish.steps.at(-1), after: [], prompt: [], actions: [{ action: "transfer", times: 1 }] }] };
};

export const applyDeal = (dishes, bought) =>
  dishes.map((dish) => without(dish, bought.filter((item) => item.dish === dish.name).map((item) => item.thing)));

const offers = (dishes, kitchen, bought) => {
  const things = readyThings(dishes)
    .map(({ dish, thing }) => ({ kind: "buy", dish: dishes[dish].name, thing }))
    .filter((offer) => !bought.some((item) => item.dish === offer.dish && item.thing === offer.thing));
  const helper = kitchen.cooks < 2 ? [{ kind: "helper" }] : [];
  const drops = dishes.length > 1 ? dishes.map((dish) => ({ kind: "drop", dish: dish.name })) : [];
  return [...helper, ...things, ...drops];
};

const takeOffer = (offer, dishes, kitchen, bought) => {
  if (offer.kind === "helper") return { dishes, kitchen: { ...kitchen, cooks: kitchen.cooks + 1 }, bought };
  if (offer.kind === "drop") return { dishes: dishes.filter((dish) => dish.name !== offer.dish), kitchen, bought };
  return { dishes, kitchen, bought: [...bought, offer] };
};

export const weighOffers = function* (dishes, kitchen, pace, bought, needs) {
  for (const offer of offers(dishes, kitchen, bought)) {
    const after = takeOffer(offer, dishes, kitchen, bought);
    const dinner = planDinner(applyDeal(after.dishes, after.bought), after.kitchen, pace);
    yield { ...offer, saves: Math.max(0, needs - dinner.needs) };
  }
};