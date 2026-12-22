#!/usr/bin/env node
/**
 * READY gate. Usage: node gate.mjs --dir .video/<slug>
 * Prints READY or BLOCKED.
 */
import fs from "node:fs";
import path from "node:path";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}

const dir = path.resolve(arg("dir", ".video"));
const qaDir = path.join(dir, "qa");
const blockers = [];

function readObject(rel) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(qaDir, rel), "utf8"));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch (error) {
    if (error.code === "ENOENT") {
      blockers.push(`missing qa/${rel}`);
      return null;
    }
  }
  blockers.push(`invalid qa/${rel}`);
  return null;
}

const report = readObject("report.json");
if (report && report.ok !== true) blockers.push("ship failed — see qa/report.json");

try {
  const review = fs.readFileSync(path.join(qaDir, "visual-review.md"), "utf8");
  const verdicts = [...review.matchAll(/^\s*(?:#+\s*)?verdict\s*[:\-]?\s*([^\r\n]+)/gim)];
  if (verdicts.length !== 1 || verdicts[0][1].trim().toUpperCase() !== "PASS") {
    blockers.push("visual review requires one unambiguous PASS verdict");
  }
} catch {
  blockers.push("missing or unreadable qa/visual-review.md");
}

const acceptance = readObject("storyboard-accepted.json");
if (acceptance && acceptance.accepted !== true) blockers.push("storyboard not accepted");

const ready = blockers.length === 0;
const out = {
  status: ready ? "READY" : "BLOCKED",
  at: new Date().toISOString(),
  blockers,
};
fs.mkdirSync(qaDir, { recursive: true });
fs.writeFileSync(path.join(qaDir, "gate.json"), JSON.stringify(out, null, 2));
console.log(ready ? "READY" : "BLOCKED");
console.log(JSON.stringify(out, null, 2));
process.exit(ready ? 0 : 1);
