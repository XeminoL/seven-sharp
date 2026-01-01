import { writeFileSync } from "node:fs";
import { loadCooks } from "./cooks.js";
import { measurePace } from "./measure.js";

const pace = measurePace(await loadCooks());
writeFileSync(new URL("../dinner/shelf/pace.json", import.meta.url), JSON.stringify(pace, null, 2));
console.log(pace);