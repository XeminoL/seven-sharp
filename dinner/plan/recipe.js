const FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 0.33, "⅔": 0.67 };
const COUNT = String.raw`(?:\d+\s*[½¼¾⅓⅔]|\d+(?:\.\d+)?|[½¼¾⅓⅔]|an?(?=\s+(?:hour|minute))|half an(?=\s+hour)|a few|a couple of)`;
const UNIT = String.raw`(hours?|hrs?|h|minutes?|mins?|min|seconds?|secs?)\b`;
const LENGTH = new RegExp(String.raw`(${COUNT})(?:\s*(?:-|–|\u2014|to|or)\s*(${COUNT}))?[\s-]*${UNIT}(?:(?:\s*and\s*|,?\s*)(${COUNT})\s*(?:minutes?|mins?)\b)?`, "i");
const HEAT = /(\d{3})\s*(?:°|º|degrees|deg)?\s*([CF])\b/i;
const GAS = /gas mark\s*(\d)/i;

const PLACES = [
  ["warm", /^(?:pre-?heat|heat)\b.*\boven\b|\bpre-?heat (?:the |your )?oven/i],
  ["oven", /\b(?:bake|baking|roast|broil)\b|\b(?:in|into|to)\b[^.;]{0,30}\boven\b/i],
  ["burner", /\b(?:simmer|boil|poach|stew|steam|parboil)\b/i],
  ["wait", /\b(?:rest|stand|cool|chill|refrigerate|marinate|soak|rise|prove|freeze|leave|set aside|sit|overnight)\b/i],
];
const TENDED = /\bstir(?:ring)?\b(?!.{0,20}(?:occasionally|sometimes|now and then|once|halfway))/i;
const BOUGHT_MINCED = /\b(?:minced|ground)\b.*\b(?:beef|pork|lamb|meat|chicken|turkey|veal)\b/i;
const LOW = /\b(?:low heat|cover|covered|lid)\b/i;
const GUESS = { oven: [25, 40], burner: [8, 15], wait: [5, 15] };
const WARMING = [12, 15];
const LONG_COOK = 12;

const DOING = {
  chop: "chop", dice: "chop", cube: "cut", halve: "cut", quarter: "cut", cut: "cut", trim: "cut", carve: "cut", slice: "slice", julienne: "slice", peel: "peel", mince: "mince", crush: "mince",
  grate: "grate", shred: "grate", zest: "grate", rinse: "rinse", wash: "rinse", drain: "drain", strain: "drain", mix: "mix", combine: "mix", toss: "mix", fold: "mix", knead: "whisk", mash: "whisk",
  whisk: "whisk", beat: "whisk", stir: "stir", add: "add", pour: "pour", place: "place", put: "place", arrange: "place", season: "season", sprinkle: "season", rub: "spread", spread: "spread",
  brush: "spread", roll: "roll", shape: "roll", form: "roll", measure: "measure", crack: "crack", transfer: "transfer", remove: "transfer", serve: "transfer", garnish: "season",
};
const DONE = { chopped: "chop", diced: "chop", cubed: "cut", halved: "cut", quartered: "cut", sliced: "slice", julienned: "slice", peeled: "peel", minced: "mince", crushed: "mince", grated: "grate", shredded: "grate", zested: "grate", trimmed: "cut" };
const MOST_ACTIONS = 4;
const MOST_ITEMS = 6;
const MEASURES = /\b(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|g|kg|ml|l|oz|ounces?|lb|lbs|pounds?|grams?|cans?|cloves?|pinch|handful|large|small|medium|fresh|freshly|finely|roughly|thinly|coarsely|about|of|and|the|a|an|or|into|ground)\b/gi;

const HEADINGS = { ingredients: /^(?:ingredients|you will need|what you need)\b/i, method: /^(?:method|directions|instructions|procedure|preparation|steps|how to make)\b/i };
const BULLET = /^\s*(?:[-*•‣·]|\(?\d{1,2}[.)](?=\s)|step \d+[:.]?)\s*/i;
const AMOUNT = /^\s*(?:[-*•]\s*)?(?:\d|[½¼¾⅓⅔]|a (?:pinch|handful|few)\b)/i;

const amountOf = (text) => {
  if (!text) return null;
  if (/^half/i.test(text)) return 0.5;
  if (/^a few/i.test(text)) return 3;
  if (/^a couple/i.test(text)) return 2;
  if (/^an?$/i.test(text.trim())) return 1;
  const part = Object.keys(FRACTIONS).find((sign) => text.includes(sign));
  return (parseFloat(text) || 0) + (part ? FRACTIONS[part] : 0);
};

const EACH_SIDE = /^\s*(?:on |per |for )?(?:each|every|per|a) side/i;

export const minutesIn = (text) => {
  const found = text.match(LENGTH);
  if (!found) return /\bovernight\b/i.test(text) ? [480, 600] : null;
  const unit = /^h/i.test(found[3]) ? 60 : /^s/i.test(found[3]) ? 1 / 60 : 1;
  const low = amountOf(found[1]) * unit;
  const high = (amountOf(found[2]) ?? amountOf(found[1])) * unit;
  const extra = unit === 60 ? amountOf(found[4]) ?? 0 : 0;
  const sides = EACH_SIDE.test(text.slice(found.index + found[0].length)) ? 2 : 1;
  return [(low + extra) * sides, (Math.max(low, high) + extra) * sides];
};

export const heatIn = (text) => {
  const found = text.match(HEAT);
  if (found) return found[2].toUpperCase() === "C" ? Number(found[1]) : Math.round((((Number(found[1]) - 32) * 5) / 9) / 5) * 5;
  const gas = text.match(GAS);
  return gas ? 120 + 15 * Number(gas[1]) + 5 : null;
};

const sentences = (line) =>
  line
    .split(/(?<=[a-z0-9)°CF][.!?])\s+(?=[A-Z])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .reduce((kept, sentence) => {
      if (kept.length && sentence.split(/\s+/).length < 4) kept[kept.length - 1] += ` ${sentence}`;
      else kept.push(sentence);
      return kept;
    }, []);

const sortLines = (text) => {
  const lines = text.replaceAll("\r", "").split("\n").map((line) => line.trim()).filter(Boolean);
  const sorted = { title: null, ingredients: [], method: [] };
  let part = null;
  lines.forEach((line, index) => {
    const heading = Object.keys(HEADINGS).find((name) => HEADINGS[name].test(line) && line.split(/\s+/).length < 5 && !/[.!]$/.test(line));
    if (heading) part = heading;
    else if (index === 0 && !AMOUNT.test(line) && line.split(/\s+/).length < 9 && !/[.!]$/.test(line)) sorted.title = line;
    else if (part) sorted[part].push(line.replace(BULLET, ""));
    else if (AMOUNT.test(line) && !BULLET.test(line) && line.split(/\s+/).length < 14) sorted.ingredients.push(line);
    else sorted.method.push(line.replace(BULLET, ""));
  });
  return sorted;
};

const actionsIn = (words) => {
  const found = [...words.toLowerCase().matchAll(/[a-z]+/g)].map(([word]) => DOING[word]).filter(Boolean);
  const kinds = [...new Set(found)].slice(0, MOST_ACTIONS);
  return (kinds.length ? kinds : ["other"]).map((action) => ({ action, times: 1 }));
};

const placeOf = (words, minutes) => {
  const [name] = PLACES.find(([, sign]) => sign.test(words)) ?? ["hands"];
  if (name === "warm" && minutes && !/^pre-?heat/i.test(words)) return "wait";
  if (name === "hands" && minutes && minutes[1] < LONG_COOK && TENDED.test(words)) return "hands";
  if (name === "hands" && minutes && (minutes[1] >= LONG_COOK || LOW.test(words))) return "burner";
  if (name === "wait" && !minutes && !/\b(?:overnight|marinate|soak|chill|refrigerate|rise|cool|rest)\b/i.test(words)) return "hands";
  return name;
};

const readMethod = (lines) => {
  let heat = null;
  return lines.flatMap(sentences).map((words, index) => {
    const stated = minutesIn(words);
    const place = placeOf(words, stated);
    heat = heatIn(words) ?? heat;
    const warming = place === "warm";
    const alone = place !== "hands";
    const minutes = warming ? WARMING : stated ?? (alone ? GUESS[place] : null);
    return {
      id: `step${index}`,
      words,
      place: warming ? "oven" : place,
      warming,
      heat: warming || place === "oven" ? heat ?? 180 : null,
      minutes,
      actions: minutes ? [] : actionsIn(words),
      guess: alone && !warming && !stated,
      after: [],
      prompt: [],
      ready: null,
    };
  });
};

const nounOf = (line) => {
  const bare = line.replace(/\([^)]*\)/g, "").split(",")[0].replace(MEASURES, " ").replace(/[\d½¼¾⅓⅔.\/–-]+/g, " ");
  const words = bare.split(/\s+/).filter((word) => word && !(word.toLowerCase() in DONE));
  return words.at(-1)?.toLowerCase().replace(/(?:es|s)$/, "") ?? null;
};

const asBought = (line) => {
  const [thing, ...rest] = line.replace(/^[\d\s½¼¾⅓⅔.\/-]+/, "").split(/,\s*/);
  return [...rest, thing].join(" ").toLowerCase();
};

const readPreparation = (lines) =>
  lines.flatMap((line, index) => {
    const done = [...line.toLowerCase().matchAll(/[a-z]+/g)].map(([word]) => word).filter((word) => word in DONE);
    const noun = nounOf(line);
    if (!done.length || !noun || BOUGHT_MINCED.test(line)) return [];
    const measured = /\b(?:cups?|tbsp|tsp|g|kg|ml|oz|lb|tablespoons?|teaspoons?)\b/i.test(line);
    const items = measured ? 1 : Math.min(MOST_ITEMS, Math.max(1, Math.round(amountOf(line.match(/^[\d\s½¼¾⅓⅔.]+/)?.[0]) ?? 1)));
    return [{ id: `prep${index}`, words: `Get ready: ${line}`, place: "hands", heat: null, minutes: null, actions: [...new Set(done)].map((word) => ({ action: DONE[word], times: items })), after: [], prompt: [], ready: asBought(line), noun }];
  });

const linkUp = (preparation, method) => {
  const warming = method.find((step) => step.warming);
  let before = null;
  for (const step of method) {
    if (step.warming) continue;
    if (before) {
      step.after.push(before.id);
      const heated = before.place === "oven" || before.place === "burner" || (before.place === "hands" && before.minutes);
      if (heated && (step.place === "hands" || step.place === "burner")) step.prompt.push(before.id);
    }
    before = step;
  }
  if (warming) method.find((step) => step.place === "oven" && !step.warming)?.after.push(warming.id);
  for (const { id, noun } of preparation) {
    const working = method.filter((step) => !step.warming);
    (working.find((step) => step.words.toLowerCase().includes(noun)) ?? working[0])?.after.push(id);
  }
};

const inOrder = (steps) => {
  const placed = new Set();
  const order = [];
  while (order.length < steps.length) {
    const next = steps.find((step) => !placed.has(step.id) && step.after.every((id) => placed.has(id)));
    placed.add(next.id);
    order.push(next);
  }
  return order;
};

export const readRecipe = (text) => {
  const { title, ingredients, method } = sortLines(text);
  const doing = readMethod(method);
  if (!doing.length) return null;
  const preparation = readPreparation(ingredients);
  linkUp(preparation, doing);
  const steps = inOrder([...preparation, ...doing]).map(({ noun, warming, ...step }) => step);
  return { name: title ?? "My recipe", tags: ["mine"], keeps: 10, steps };
};