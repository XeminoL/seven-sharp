export const makeDice = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

export const bell = (dice) => Math.sqrt(-2 * Math.log(1 - dice())) * Math.cos(2 * Math.PI * dice());

const gamma = (shape, dice) => {
  const base = shape - 1 / 3;
  const scale = 1 / Math.sqrt(9 * base);
  for (;;) {
    const pull = bell(dice);
    const size = (1 + scale * pull) ** 3;
    if (size > 0 && Math.log(1 - dice()) < 0.5 * pull * pull + base - base * size + base * Math.log(size)) return base * size;
  }
};

export const drawTime = ({ low, likely, high }, dice) => {
  if (high <= low) return likely;
  const early = gamma(1 + (4 * (likely - low)) / (high - low), dice);
  const late = gamma(1 + (4 * (high - likely)) / (high - low), dice);
  return low + ((high - low) * early) / (early + late);
};