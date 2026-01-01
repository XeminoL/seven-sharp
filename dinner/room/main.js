import { readCards } from "../plan/cards.js";
import { planDinner } from "../plan/dinner.js";
import { applyDeal, weighOffers } from "../plan/bargain.js";
import { expected, threeTimes } from "../plan/pace.js";
import { find, make } from "./make.js";
import { fromClock, inMinutes, secondsToday, toClock } from "./clock.js";
import { drawScore } from "./score.js";
import { watchEvening } from "./watch.js";
import { startCooking } from "./cooking.js";
import { openPasting } from "./pasting.js";
import { eveningNow, lastMenu, ownDishes, ownPace } from "./keep.js";

const FIRST_MENU = ["Meatballs in tomato sauce", "Spaghetti", "Garlic bread", "Green salad"];
const WORTH_SITTING = 300;
const WORTH_SAYING = 105;
const FAMILIES = ["roast", "main", "rice", "Tết", "side", "soup", "sauce", "pudding"];

const loaded = async (path, as) => {
  const answer = await fetch(new URL(`../shelf/${path}`, import.meta.url));
  if (!answer.ok) throw new Error(`${path} did not load`);
  return answer[as]();
};

const sayBroken = (reason) => {
  find("odds").textContent = "The dishes did not load. Check your connection and open the page again.";
  find("start").textContent = "";
  throw reason;
};

const [cards, pace] = await Promise.all([loaded("cards.txt", "text"), loaded("pace.json", "json")]).catch(sayBroken);
const shelf = readCards(cards);
let order = { dishes: FIRST_MENU, hour: "19:00", cooks: 1, burners: 4, bought: [] };
let dinner = null;
let stopWatching = null;
let weighing = 0;

const allDishes = () => [...shelf, ...ownDishes.read()];
const dishNamed = (name) => allDishes().find((dish) => dish.name === name);
const menuOf = ({ dishes }) => dishes.map(dishNamed).filter(Boolean);
const kitchenOf = ({ cooks, burners }) => ({ cooks: Number(cooks), burners: Number(burners) });

const plannedFor = (wanted) => planDinner(applyDeal(menuOf(wanted), wanted.bought), kitchenOf(wanted), ownPace(pace));

const change = (part) => {
  order = { ...order, ...part };
  order.bought = order.bought.filter((item) => order.dishes.includes(item.dish));
  lastMenu.write(order);
  showAll();
};

const showChosen = () => {
  find("hour").value = order.hour;
  find("cooks").value = order.cooks;
  find("burners").value = order.burners;
  find("chosen").replaceChildren(...order.dishes.map((name) =>
    make("li", {}, make("button", { type: "button", class: "quiet", title: `Take ${name} off the menu`, onclick: () => change({ dishes: order.dishes.filter((other) => other !== name) }) }, name))));
  const left = allDishes().filter(({ name }) => !order.dishes.includes(name));
  const family = (dish) => FAMILIES.findIndex((tag) => dish.tags.includes(tag));
  find("dishes").replaceChildren(...left.sort((a, b) => family(a) - family(b)).map(({ name }) =>
    make("button", { type: "button", onclick: () => change({ dishes: [...order.dishes, name] }) }, name)));
};

const showAnswer = () => {
  const hour = fromClock(order.hour);
  const begins = hour - dinner.needs;
  find("start").textContent = toClock(begins);
  const usually = Math.min(0, dinner.usual.ready);
  find("odds").textContent = `Nine evenings in ten, everything is on the table by ${order.hour}. Most evenings it is ready around ${toClock(hour + usually)}.`;
  const now = secondsToday();
  const tooLate = begins < now && hour > now;
  find("past").hidden = !tooLate;
  if (tooLate) find("past").textContent = `That was ${inMinutes(now - begins)} ago. Starting now, count on ${toClock(now + dinner.needs)}.`;
};

const tell = (words) => (find("told").textContent = words);

const showScore = () => {
  const { picture } = drawScore(dinner, dinner.usual, fromClock(order.hour), tell);
  find("score").replaceChildren(picture);
  tell("");
};

const restsIn = ({ network, usual }) => {
  const mine = network.jobs.filter((job) => job.place === "hands").sort((a, b) => usual.start[a.index] - usual.start[b.index]);
  if (order.cooks > 1) return [];
  return mine.slice(1).map((job, index) => ({ from: usual.end[mine[index].index], to: usual.start[job.index] })).filter(({ from, to }) => to - from > WORTH_SITTING);
};

const showJobs = () => {
  const hour = fromClock(order.hour);
  const { network, usual } = dinner;
  const jobs = network.jobs.map((job) => ({
    from: usual.start[job.index],
    line: make("li", { class: job.place === "hands" ? "" : "alone" },
      make("time", {}, toClock(hour + usual.start[job.index])),
      make("span", {}, job.words, " ", make("small", {}, `${network.dishes[job.dish].name}, ${inMinutes(job.usual)}`))),
  }));
  const rests = restsIn(dinner).map(({ from, to }) => ({
    from,
    line: make("li", { class: "idle" }, make("time", {}, toClock(hour + from)), make("span", {}, `Your hands are free for ${inMinutes(to - from)}.`)),
  }));
  find("jobs").replaceChildren(...[...jobs, ...rests].sort((a, b) => a.from - b.from).map(({ line }) => line));
};

const wording = {
  helper: () => "Get someone to help you cook",
  buy: ({ thing }) => `Buy ${thing} ready`,
  drop: ({ dish }) => `Leave out the ${dish.toLowerCase()}`,
};

const takeDeal = (deal) => {
  if (deal.kind === "helper") change({ cooks: 2 });
  else if (deal.kind === "drop") change({ dishes: order.dishes.filter((name) => name !== deal.dish) });
  else change({ bought: [...order.bought, { dish: deal.dish, thing: deal.thing }] });
};

const dealLine = (deal) =>
  make("li", {}, make("b", {}, inMinutes(deal.saves)), make("span", {}, wording[deal.kind](deal)), make("button", { type: "button", class: "quiet", onclick: () => takeDeal(deal) }, "Do that"));

const takenLine = (item) =>
  make("li", { class: "taken" }, make("b", {}, "bought"), make("span", {}, item.thing), make("button", { type: "button", class: "quiet", onclick: () => change({ bought: order.bought.filter((other) => other !== item) }) }, "Undo"));

const list = (things) => (things.length < 2 ? things.join("") : `${things.slice(0, -1).join(", ")} or ${things.at(-1)}`);

const showDeals = async () => {
  const turn = ++weighing;
  const { needs } = dinner;
  const found = [];
  const paint = (finished) => {
    const worth = found.filter((deal) => deal.saves >= WORTH_SAYING).sort((a, b) => (a.kind === "drop") - (b.kind === "drop") || b.saves - a.saves);
    find("deals").replaceChildren(...order.bought.map(takenLine), ...worth.map(dealLine));
    const useless = found.filter((deal) => deal.kind === "buy" && deal.saves < WORTH_SAYING).map((deal) => deal.thing);
    const alone = found.some((deal) => deal.kind === "helper" && deal.saves < WORTH_SAYING);
    find("useless").textContent = !finished ? "Working it out..." : [
      useless.length ? `Buying ${list([...new Set(useless)])} ready would not get you to the table any sooner.` : "",
      alone ? "Neither would a second cook." : "",
    ].join(" ");
  };
  paint(false);
  for (const deal of weighOffers(menuOf(order), kitchenOf(order), ownPace(pace), order.bought, needs)) {
    found.push(deal);
    await new Promise((resume) => setTimeout(resume));
    if (turn !== weighing) return;
  }
  paint(true);
};

const showAll = () => {
  stopWatching?.();
  showChosen();
  const empty = !menuOf(order).length;
  for (const id of ["answer", "plan", "sooner", "sheet"]) find(id).hidden = empty;
  weighing++;
  if (empty) {
    find("shelf").open = true;
    return;
  }
  dinner = plannedFor(order);
  showAnswer();
  showScore();
  showJobs();
  showDeals();
};

const nextTime = (clock) => {
  const date = new Date();
  const ahead = fromClock(clock) - secondsToday(date);
  return Math.round(date.getTime() / 1000) + (ahead < -3600 ? ahead + 86400 : ahead);
};

const showCooking = (on) => {
  find("planning").hidden = on;
  find("cooking").hidden = !on;
  window.scrollTo(0, 0);
};

const goCooking = (kept = null) => {
  stopWatching?.();
  weighing++;
  const hour = fromClock(order.hour);
  const now = secondsToday();
  const late = !kept && hour > now && hour - dinner.needs < now;
  const dinnerAt = kept?.dinnerAt ?? (late ? Math.round(Date.now() / 1000 + dinner.needs) : nextTime(order.hour));
  showCooking(true);
  startCooking(dinner, dinnerAt, order, () => {
    eveningNow.write(null);
    showCooking(false);
    showAll();
  }, kept?.state);
};

find("hour").addEventListener("change", ({ target }) => target.value && change({ hour: target.value }));
find("cooks").addEventListener("change", ({ target }) => change({ cooks: Number(target.value) }));
find("burners").addEventListener("change", ({ target }) => change({ burners: Number(target.value) }));
find("order").addEventListener("submit", (event) => event.preventDefault());
find("cook").addEventListener("click", () => goCooking());
find("watch").addEventListener("click", () => {
  stopWatching?.();
  stopWatching = watchEvening(dinner, ownPace(pace), fromClock(order.hour), find("score"), tell);
});
find("own").addEventListener("click", () =>
  openPasting((step) => expected(threeTimes(step, ownPace(pace))), (name) => Boolean(dishNamed(name)), (dish) => {
    ownDishes.write([...ownDishes.read(), dish]);
    change({ dishes: [...order.dishes, dish.name] });
  }));

const kept = eveningNow.read();
order = { ...order, ...(kept?.menu ?? lastMenu.read() ?? {}) };
showAll();
if (kept && dinner && kept.state.start.length === dinner.network.jobs.length && Date.now() / 1000 - kept.dinnerAt < 7200) goCooking(kept);
else if (kept) eveningNow.write(null);
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js");