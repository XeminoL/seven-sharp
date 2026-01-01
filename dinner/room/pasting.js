import { find, make } from "./make.js";
import { readRecipe } from "../plan/recipe.js";

const choice = (step) => {
  const select = make("select", { "aria-label": "Who does it" }, make("option", { value: "hands" }, "your hands"), make("option", { value: "alone" }, "by itself"));
  select.value = step.place === "hands" ? "hands" : "alone";
  return select;
};

const editRow = (step, usual) => {
  const minutes = step.minutes ? (step.minutes[0] + step.minutes[1]) / 2 : usual(step) / 60;
  const time = make("input", { type: "number", min: "0.5", step: "0.5", value: String(Math.max(0.5, Math.round(minutes * 2) / 2)), "aria-label": "Minutes" });
  const who = choice(step);
  const row = make("div", { class: step.guess ? "guess" : "" }, make("span", {}, step.words), who, make("label", {}, time, " min"));
  return { row, step, time, who, shown: time.value };
};

const settle = ({ step, time, who, shown }) => {
  const alone = who.value === "alone";
  const place = alone ? (step.place === "hands" ? "burner" : step.place) : "hands";
  const minutes = Math.max(0.5, Number(time.value) || 1);
  const changed = time.value !== shown || (place !== "hands" && !step.minutes);
  return { ...step, place, minutes: changed ? [minutes * 0.9, minutes * 1.1] : step.minutes, guess: false };
};

export const openPasting = (usual, taken, onKeep) => {
  const box = find("paste");
  let dish = null;
  let rows = [];
  const show = (checking) => {
    find("pasting").hidden = checking;
    find("checking").hidden = !checking;
  };
  find("read").onclick = () => {
    dish = readRecipe(find("text").value);
    find("trouble").textContent = dish ? "" : "I could not find any steps in that. Paste the method as well.";
    if (!dish) return;
    rows = dish.steps.map((step) => editRow(step, usual));
    find("steps").replaceChildren(...rows.map(({ row }) => row));
    show(true);
  };
  find("again").onclick = () => show(false);
  find("keep").onclick = () => {
    let name = dish.name;
    while (taken(name)) name += " again";
    onKeep({ ...dish, name, steps: rows.map(settle) });
    find("text").value = "";
    box.close();
  };
  find("trouble").textContent = "";
  show(false);
  box.showModal();
};