import { draw } from "./make.js";
import { inMinutes, toClock } from "./clock.js";

const WIDE = 1000;
const LEFT = 150;
const RIGHT = 14;
const TOP = 34;
const ROW = 58;
const BAR = 30;
const GRID = [5, 10, 15, 30, 60];
const PAD = 5;
const LETTER = 7.4;

const gridStep = (length) => GRID.find((minutes) => length / (minutes * 60) <= 9) * 60;

const shorten = (words, brief, room) => {
  const letters = Math.floor((room - 2 * PAD) / LETTER);
  if (letters < 4) return "";
  const bare = words.replace(/\.$/, "");
  if (bare.length <= letters) return bare;
  return brief.length <= letters ? brief : "";
};

const briefly = (job) => (/\d/.test(job.id) ? job.words.match(/[\p{L}]+/u)[0] : job.id).toLowerCase();

const hatch = () =>
  draw("pattern", { id: "steam", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(25)" },
    draw("rect", { width: 7, height: 7, fill: "var(--steam)" }),
    draw("path", { d: "M0 0V7", stroke: "var(--steam-line)", "stroke-width": 1.4 }));

const rowLabel = (name, y) => {
  const words = name.split(" ");
  const half = name.length > 17 ? Math.ceil(words.length / 2) : words.length;
  const lines = [words.slice(0, half).join(" "), words.slice(half).join(" ")].filter(Boolean);
  return draw("text", { "font-size": 16, "text-anchor": "end" },
    ...lines.map((line, index) => draw("tspan", { x: LEFT - 14, y: y + 5 + (index - (lines.length - 1) / 2) * 17 }, line)));
};

const coveredBy = (jobs, job, evening, at) =>
  jobs
    .filter((other) => other.dish === job.dish && other.place === "hands" && evening.start[other.index] < evening.start[job.index] + 60 && evening.end[other.index] > evening.start[job.index])
    .reduce((edge, other) => Math.max(edge, at(evening.end[other.index])), at(evening.start[job.index]));

export const drawScore = (dinner, evening, hour, onTell) => {
  const { network, plan, kitchen } = dinner;
  const from = Math.min(evening.doors, ...evening.start);
  const to = Math.max(0, evening.ready);
  const tall = TOP + network.dishes.length * ROW + 18;
  const at = (time) => LEFT + ((time - from) / (to - from)) * (WIDE - LEFT - RIGHT);
  const row = (dish) => TOP + dish * ROW + ROW / 2;
  const picture = draw("svg", { viewBox: `0 0 ${WIDE} ${tall}`, role: "img", "aria-label": "Timeline of the evening" }, draw("defs", {}, hatch()));

  const step = gridStep(to - from);
  for (let tick = Math.ceil((hour + from) / step) * step - hour; tick <= to; tick += step) {
    if (to - tick < step * 0.45 && tick !== 0) continue;
    picture.append(
      draw("path", { d: `M${at(tick)} ${TOP - 6}V${tall - 10}`, stroke: "var(--steam)", "stroke-width": 1 }),
      draw("text", { x: at(tick), y: 18, "font-size": 14, "text-anchor": tick === to ? "end" : "middle" }, toClock(hour + tick)));
  }
  picture.append(draw("path", { d: `M${at(0)} ${TOP - 10}V${tall - 6}`, stroke: "var(--ink)", "stroke-width": 3 }));

  network.dishes.forEach((dish, index) => picture.append(rowLabel(dish.name, row(index))));

  const bars = network.jobs.map((job) => {
    const begins = at(evening.start[job.index]);
    const width = Math.max(2, at(evening.end[job.index]) - begins - 1.5);
    const mine = job.place === "hands";
    const covered = mine ? 0 : coveredBy(network.jobs, job, evening, at) - begins;
    const label = shorten(job.words, briefly(job), width - covered);
    const tell = () => onTell(`${toClock(hour + evening.start[job.index])}, ${inMinutes(evening.end[job.index] - evening.start[job.index])}: ${job.words}`);
    const bar = draw("g", { onclick: tell, onpointerenter: tell },
      draw("rect", { x: begins, y: row(job.dish) - BAR / 2, width, height: BAR, fill: mine ? "var(--rim)" : "url(#steam)" }),
      label ? draw("text", { x: begins + covered + PAD, y: row(job.dish) + 5, "font-size": 14, style: `fill:${mine ? "var(--enamel)" : "var(--ink)"}` }, label) : null);
    picture.append(bar);
    return bar;
  });

  const threads = Array.from({ length: kitchen.cooks }, (_, cook) => {
    const visits = network.jobs.filter((job) => job.place === "hands" && plan.lane[job.index] === cook).sort((a, b) => evening.start[a.index] - evening.start[b.index]);
    const lift = BAR / 2 + 5;
    let path = "";
    for (const job of visits) {
      const y = row(job.dish) + lift;
      const begins = at(evening.start[job.index]);
      path += `${path ? `H${begins}V${y}` : `M${begins} ${y}`}H${at(evening.end[job.index])}`;
    }
    const line = draw("path", { d: path || "M0 0", fill: "none", stroke: "var(--tomato)", "stroke-width": 3.5, "stroke-linejoin": "round", "stroke-dasharray": cook ? "9 5" : null });
    picture.append(line);
    return line;
  });

  return { picture, bars, threads, at, from, to, tall, row };
};