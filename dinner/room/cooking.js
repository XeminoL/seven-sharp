import { find, make } from "./make.js";
import { countdown, toClock } from "./clock.js";
import { tally } from "../plan/pace.js";
import { eveningNow, learnFrom } from "./keep.js";
import { isAhead, isPrompt, orderOfWork } from "../plan/evening.js";

const TICK = 1000;
const LEAST_TO_LEARN = 4;

const forecast = ({ network, plan }, cushion, state, now) => {
  const end = [];
  const free = new Map();
  for (const index of plan.order) {
    const job = network.jobs[index];
    if (state.end[index] !== null) end[index] = state.end[index];
    else {
      const due = isAhead(job) || isPrompt(job) ? now : Math.max(now, plan.start[index] - cushion.hot);
      const lane = `${job.place === "hands" ? "cook" : job.place}${plan.lane[index]}`;
      const from = state.start[index] ?? Math.max(due, plan.lane[index] >= 0 ? free.get(lane) ?? now : now, ...job.before.map((earlier) => end[earlier]));
      end[index] = Math.max(now, from + job.usual);
      free.set(lane, end[index]);
    }
  }
  return Math.max(...end);
};

const ring = () => {
  try {
    const sound = new AudioContext();
    [0, 0.28, 0.56].forEach((delay) => {
      const tone = sound.createOscillator();
      const level = sound.createGain();
      tone.frequency.value = 1320;
      level.gain.setValueAtTime(0.25, sound.currentTime + delay);
      level.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + delay + 0.24);
      tone.connect(level).connect(sound.destination);
      tone.start(sound.currentTime + delay);
      tone.stop(sound.currentTime + delay + 0.25);
    });
  } catch {
    return;
  }
};

export const startCooking = (dinner, dinnerAt, menu, onLeave, kept = null, clock = () => Date.now() / 1000) => {
  const { network, plan, cushion, kitchen } = dinner;
  const { jobs, dishes } = network;
  plan.order ??= orderOfWork(network, plan);
  const state = kept ?? { start: jobs.map(() => null), end: jobs.map(() => null) };
  const rung = new Set();
  let awake = null;
  let timer = null;

  const now = () => clock() - dinnerAt;
  const done = (index) => state.end[index] !== null;
  const canStart = (job) => job.before.every(done);
  const due = (job) => (isAhead(job) || isPrompt(job) ? -Infinity : plan.start[job.index] - cushion.hot);
  const save = () => eveningNow.write({ menu, dinnerAt, state });

  const begin = (job) => {
    state.start[job.index] = now();
    save();
    show();
  };

  const finish = (job) => {
    state.start[job.index] ??= now();
    state.end[job.index] = now();
    save();
    show();
  };

  const card = (job, button, act, hot = false) =>
    make("div", { class: hot ? "card fire" : "card" },
      make("p", { class: "whose" }, dishes[job.dish].name),
      make("p", { class: "what" }, job.words),
      make("button", { type: "button", onclick: () => act(job) }, button));

  const handsCard = (cook, time) => {
    const mine = plan.order.map((index) => jobs[index]).filter((job) => job.place === "hands" && plan.lane[job.index] === cook && !done(job.index));
    const job = mine.find((candidate) => state.start[candidate.index] !== null) ?? mine.find(canStart);
    const label = kitchen.cooks > 1 ? `Cook ${cook + 1}` : null;
    if (!job) return mine.length ? restCard(label, null) : null;
    if (state.start[job.index] === null && due(job) > time + 30) return restCard(label, due(job), job);
    if (state.start[job.index] === null) {
      state.start[job.index] = time;
      save();
    }
    const face = card(job, "Done", finish);
    if (label) face.prepend(make("p", { class: "whose" }, label));
    return face;
  };

  const restCard = (label, until, job) =>
    make("div", { class: "card" },
      make("p", { class: "whose" }, label ?? "You"),
      make("p", { class: "what" }, until === null ? "Nothing to do until something is ready." : `Nothing to do until ${toClock(clockOf(until))}.`),
      job ? make("button", { type: "button", class: "quiet", onclick: () => begin(job) }, `Go on early: ${job.words}`) : null);

  const clockOf = (time) => {
    const date = new Date((dinnerAt + time) * 1000);
    return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
  };

  const wrapUp = () => {
    const evening = tally(jobs, jobs.map((job) => state.end[job.index] - state.start[job.index]));
    const enough = evening.steps >= LEAST_TO_LEARN;
    const off = enough ? evening.spent / evening.planned - 1 : 0;
    if (enough) learnFrom(evening);
    const speed = Math.round(Math.abs(off) * 100);
    const ready = Math.max(...state.end);
    find("heading").textContent = `Everything is ready at ${toClock(clockOf(ready))}. Call them to the table.`;
    find("after").textContent = speed >= 5 ? `Your hands took ${speed}% ${off < 0 ? "less" : "more"} time than I expected. I will count on that next time.` : "";
    find("cards").replaceChildren();
    find("alone").hidden = true;
    eveningNow.write(null);
    stop();
  };

  const show = () => {
    const time = now();
    find("now").textContent = toClock(clockOf(time));
    if (jobs.every((job) => done(job.index))) return wrapUp();
    const running = jobs.filter((job) => job.place !== "hands" && state.start[job.index] !== null && !done(job.index));
    const over = running.filter((job) => time - state.start[job.index] >= job.times.likely);
    const waiting = jobs.filter((job) => job.place !== "hands" && state.start[job.index] === null && canStart(job) && due(job) <= time);
    for (const job of [...over, ...waiting])
      if (!rung.has(`${job.index}${state.start[job.index]}`)) {
        rung.add(`${job.index}${state.start[job.index]}`);
        ring();
      }
    const cards = [
      ...over.map((job) => {
        const face = card(job, "It is ready", finish, true);
        face.querySelector(".what").textContent = `Check it: ${job.words}`;
        return face;
      }),
      ...waiting.map((job) => card(job, "Started", begin, true)),
      ...Array.from({ length: kitchen.cooks }, (_, cook) => handsCard(cook, time)),
    ].filter(Boolean);
    const shown = cards.map((face) => face.textContent).join("|");
    if (find("cards").dataset.shown !== shown) {
      find("cards").replaceChildren(...cards);
      find("cards").dataset.shown = shown;
    }
    const landing = forecast(dinner, cushion, state, time);
    find("heading").textContent = `Heading for ${toClock(clockOf(landing))}. Dinner is at ${toClock(clockOf(0))}.`;
    find("alone").hidden = !running.length;
    find("timers").replaceChildren(...running.map((job) =>
      make("li", {}, make("span", {}, `${dishes[job.dish].name}: ${job.words}`), make("b", {}, countdown(state.start[job.index] + job.times.likely - time)), make("button", { type: "button", class: "quiet", onclick: () => finish(job) }, "Ready"))));
  };

  const stop = () => {
    clearInterval(timer);
    awake?.release?.();
  };

  find("cards").dataset.shown = "";
  find("after").textContent = "";
  find("leave").onclick = () => {
    stop();
    onLeave();
  };
  navigator.wakeLock?.request("screen").then((lock) => (awake = lock), () => null);
  timer = setInterval(show, TICK);
  save();
  show();
  return { show, stop, state };
};