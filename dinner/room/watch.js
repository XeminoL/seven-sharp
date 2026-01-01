import { draw } from "./make.js";
import { toClock } from "./clock.js";
import { drawScore } from "./score.js";
import { drawEvening, liveEvening } from "../plan/evening.js";
import { makeDice } from "../plan/chance.js";

const LASTS = 11000;

export const watchEvening = (dinner, pace, hour, frame, tell, seed = Date.now()) => {
  const lasting = drawEvening(dinner.network, pace, makeDice(seed));
  const evening = liveEvening(dinner.network, dinner.plan, dinner.kitchen, lasting, dinner.cushion);
  const score = drawScore(dinner, evening, hour, () => {});
  const curtain = draw("rect", { y: 26, height: score.tall, x: 0, width: 1100, fill: "var(--enamel)", opacity: 0.86 });
  const hand = draw("path", { stroke: "var(--ink)", "stroke-width": 2 });
  score.picture.append(curtain, hand);
  frame.replaceChildren(score.picture);
  let stopped = false;
  const began = performance.now();
  const step = (now) => {
    if (stopped) return;
    const part = Math.min(1, (now - began) / LASTS);
    const time = score.from + part * (score.to - score.from);
    curtain.setAttribute("x", score.at(time));
    hand.setAttribute("d", `M${score.at(time)} 26V${score.tall}`);
    const busy = dinner.network.jobs.find((job) => job.place === "hands" && evening.start[job.index] <= time && evening.end[job.index] > time);
    tell(part < 1 ? `${toClock(hour + time)}  ${busy ? busy.words : "Nothing to do. Sit down."}` : verdict(evening, hour));
    if (part < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return () => (stopped = true);
};

const verdict = ({ ready }, hour) =>
  ready <= 0 ? `That evening everything was ready at ${toClock(hour + ready)}.` : `That evening it was ready at ${toClock(hour + ready)}, a little late. One in ten goes like that.`;