import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const page = new URL("../dinner/", import.meta.url);
const textOf = (name) => readFileSync(new URL(name, page), "utf8");

test("every script and card is packed for cooking without a connection", () => {
  const packed = textOf("sw.js");
  for (const folder of ["plan", "room"])
    for (const file of readdirSync(new URL(folder, page))) assert.ok(packed.includes(`"${file.replace(".js", "")}"`), file);
  for (const file of readdirSync(new URL("shelf", page))) assert.ok(packed.includes(`shelf/${file}`), file);
});

test("the page asks nobody else for anything", () => {
  for (const file of ["index.html", "about.html", "privacy.html", "404.html"]) assert.doesNotMatch(textOf(file), /(src|<link[^>]+href)="https?:/);
  for (const folder of ["plan", "room"])
    for (const file of readdirSync(new URL(folder, page))) assert.doesNotMatch(textOf(`${folder}/${file}`), /fetch\("|https?:\/\/(?!www\.w3\.org)/);
});