import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HOME = "https://raw.githubusercontent.com/CaptainCook4D/annotations/main/";
const PANTRY = fileURLToPath(new URL("./pantry/", import.meta.url));

const fetched = async (path) => {
  const kept = PANTRY + path.split("/").pop();
  if (!existsSync(kept)) {
    mkdirSync(PANTRY, { recursive: true });
    const answer = await fetch(HOME + path);
    if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
    writeFileSync(kept, await answer.text());
  }
  return JSON.parse(readFileSync(kept, "utf8"));
};

const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

const NAMES = [
  "blenderbananapancakes", "breakfastburritos", "broccolistirfry", "buttercorncup", "capresebruschetta", "cheesepimiento",
  "coffee", "cucumberraita", "dressedupmeatballs", "herbomeletwithfriedtomatoes", "microwaveeggsandwich", "microwavefrenchtoast",
  "microwavemugpizza", "mugcake", "panfriedtofu", "pinwheels", "ramen", "sautedmushrooms", "scrambledeggs", "spicedhotchocolate",
  "spicytunaavocadowraps", "tomatochutney", "tomatomozzarellasalad", "zoodles",
];

const timedSteps = (recordings) => {
  const steps = new Map();
  for (const recording of Object.values(recordings))
    for (const step of recording.steps) {
      const lasted = step.end_time - step.start_time;
      if (step.start_time < 0 || step.has_errors || lasted <= 0) continue;
      const key = plain(recording.activity_name) + plain(step.description);
      if (!steps.has(key)) steps.set(key, { words: step.description, takes: [] });
      steps.get(key).takes.push({ person: recording.person_id, session: recording.recording_id, lasted });
    }
  return steps;
};

const pausesOf = (recordings) =>
  Object.values(recordings).flatMap((recording) => {
    const steps = recording.steps.filter((step) => step.start_time >= 0).sort((a, b) => a.start_time - b.start_time);
    return steps.slice(1).map((step, index) => ({ person: recording.person_id, pause: Math.max(0, step.start_time - steps[index].end_time) }));
  });

export const loadCooks = async () => {
  const recordings = await fetched("annotation_json/complete_step_annotations.json");
  const steps = timedSteps(recordings);
  const recipes = [];
  for (const name of NAMES) {
    const graph = await fetched(`task_graphs/${name}.json`);
    const real = Object.entries(graph.steps).filter(([, words]) => words !== "START" && words !== "END");
    const known = new Set(real.map(([id]) => Number(id)));
    recipes.push({
      name,
      steps: real.map(([id, words]) => ({
        id: Number(id),
        words: words.split("-").slice(1).join("-").trim() || words,
        verb: words.toLowerCase().match(/[a-z]+/)[0],
        after: graph.edges.filter(([from, to]) => to === Number(id) && known.has(from)).map(([from]) => from),
        takes: steps.get(name + plain(words))?.takes ?? [],
      })),
    });
  }
  return { steps: [...steps.values()], recipes, pauses: pausesOf(recordings) };
};