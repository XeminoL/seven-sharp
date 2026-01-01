import { addUp, atOwnSpeed } from "../plan/pace.js";

const read = (name, otherwise) => {
  try {
    return JSON.parse(localStorage.getItem(name)) ?? otherwise;
  } catch {
    return otherwise;
  }
};

const write = (name, value) => {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, JSON.stringify(value));
  } catch {
    return false;
  }
  return true;
};

const drawer = (name, otherwise) => ({ read: () => read(name, otherwise), write: (value) => write(name, value) });

export const ownDishes = drawer("own-dishes", []);
export const lastMenu = drawer("menu", null);
export const eveningNow = drawer("evening", null);
export const cookedBefore = drawer("speed", { steps: 0, planned: 0, spent: 0 });

export const ownPace = (pace) => atOwnSpeed(pace, cookedBefore.read());

export const learnFrom = (evening) => cookedBefore.write(addUp(cookedBefore.read(), evening));