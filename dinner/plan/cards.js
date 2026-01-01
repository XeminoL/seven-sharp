const PLACES = { hands: "hands", burner: "burner", oven: "oven", wait: "wait" };

const minutesIn = (text) => {
  const found = text.match(/(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))? min/);
  return found && [Number(found[1]), Number(found[2] ?? found[1])];
};

const actionsIn = (text) =>
  [...text.matchAll(/([a-z]+) (\d+)(?=,|$)/g)].map(([, action, times]) => ({ action, times: Number(times) }));

const readEffort = (text) => {
  const [, place, rest] = text.trim().match(/^([a-z]+),? ?(.*)$/);
  const heat = place === "oven" ? Number(rest.match(/^\d+/)[0]) : null;
  const minutes = minutesIn(text);
  return { place: PLACES[place], heat, minutes, actions: minutes ? [] : actionsIn(rest) };
};

const readAfter = (text = "") => {
  const names = text.trim().split(/\s+/).filter(Boolean);
  return {
    after: names.map((name) => name.replace("!", "")),
    prompt: names.filter((name) => name.endsWith("!")).map((name) => name.slice(0, -1)),
  };
};

const readStep = (line) => {
  const [id, words, effort, after, ready] = line.split("|").map((part) => part.trim());
  return { id, words, ...readEffort(effort), ...readAfter(after), ready: ready || null };
};

const readDish = (block) => {
  const [head, ...lines] = block.trim().split("\n");
  const [name, tags, keeps] = head.split("|").map((part) => part.trim());
  return {
    name,
    tags: tags.split(",").map((tag) => tag.trim()),
    keeps: Number(keeps.match(/\d+/)[0]),
    steps: lines.map(readStep),
  };
};

export const readCards = (text) => text.replaceAll("\r", "").trim().split(/\n\s*\n/).map(readDish);