import { buildNetwork } from "./network.js";
import { layPlan } from "./hands.js";
import { chanceOnTime, chooseCushion, drawEvenings, liveEvening } from "./evening.js";

export const planDinner = (dishes, kitchen, pace, options = {}) => {
  const network = buildNetwork(dishes, pace);
  const plan = layPlan(network, kitchen, options);
  const evenings = drawEvenings(network, pace, options.evenings);
  const cushion = chooseCushion(network, plan, kitchen, evenings, options.promise);
  const usual = liveEvening(network, plan, kitchen, network.jobs.map((job) => job.usual), cushion);
  return { network, plan, kitchen, cushion, usual, evenings, needs: -usual.doors, chance: chanceOnTime(network, plan, kitchen, evenings, cushion) };
};