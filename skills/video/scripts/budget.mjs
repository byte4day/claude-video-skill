#!/usr/bin/env node
/**
 * Validate storyboard.json timings against settings.durationSec.
 * Usage: node budget.mjs --dir .video/<slug>
 */
import fs from "node:fs";
import path from "node:path";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}

const dir = path.resolve(arg("dir", ".video"));
const boardPath = path.join(dir, "storyboard.json");
const settingsPath = path.join(dir, "settings.json");

const errors = [];
const warnings = [];

function readObject(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch (error) {
    errors.push(`${path.basename(file)}: ${error.message}`);
    return {};
  }
  errors.push(`${path.basename(file)} must be a JSON object`);
  return {};
}

const board = readObject(boardPath);
const settings = fs.existsSync(settingsPath) ? readObject(settingsPath) : {};
const scenes = Array.isArray(board.scenes) ? board.scenes : [];
const ids = new Set();
for (const [field, value] of [["totalDurationSec", board.totalDurationSec], ["settings.durationSec", settings.durationSec]]) {
  if (value !== undefined && (!Number.isFinite(value) || value <= 0)) errors.push(`invalid ${field}`);
}

if (!scenes.length) errors.push("no scenes");

let cursor = 0;
let sum = 0;
for (const [index, s] of scenes.entries()) {
  if (!s || typeof s !== "object" || Array.isArray(s)) {
    errors.push(`scene at position ${index + 1} must be an object`);
    continue;
  }
  if (s.id != null) {
    if (ids.has(String(s.id))) errors.push(`duplicate scene id: ${s.id}`);
    ids.add(String(s.id));
  }
  if (s.startSec !== undefined && (!Number.isFinite(s.startSec) || s.startSec < 0)) {
    errors.push(`scene ${s.id ?? index + 1}: invalid startSec`);
  }
  if (!Number.isFinite(s.durationSec) || s.durationSec <= 0) {
    errors.push(`scene ${s.id ?? index + 1}: invalid durationSec`);
    continue;
  }
  if (typeof s.startSec === "number" && Math.abs(s.startSec - cursor) > 0.05) {
    warnings.push(`scene ${s.id}: startSec ${s.startSec} != expected ${cursor}`);
  }
  if (s.onScreenText && s.durationSec < 1.2) {
    warnings.push(`scene ${s.id}: text may be unreadable at ${s.durationSec}s`);
  }
  if (!s.beat) warnings.push(`scene ${s.id}: missing beat`);
  cursor += s.durationSec;
  sum += s.durationSec;
}

const target = board.totalDurationSec ?? settings.durationSec ?? sum;
if (Number.isFinite(target) && Math.abs(sum - target) > 0.5) {
  errors.push(`duration sum ${sum}s != target ${target}s`);
}
if (Number.isFinite(settings.durationSec) && Math.abs(sum - settings.durationSec) > 2) {
  warnings.push(`sum ${sum}s drifts from settings.durationSec ${settings.durationSec}s`);
}

const beats = new Set(scenes.map((s) => s?.beat).filter(Boolean));
if (!beats.has("hook") && !beats.has("key")) {
  warnings.push("no hook/key beat — weak open");
}
if (!beats.has("cta") && (settings.format === "product-ad" || settings.format === "sizzle")) {
  warnings.push("product/sizzle format without cta beat");
}

const ok = errors.length === 0;
const report = { ok, sumDurationSec: sum, targetDurationSec: target, errors, warnings, sceneCount: scenes.length };
fs.mkdirSync(path.join(dir, "qa"), { recursive: true });
fs.writeFileSync(path.join(dir, "qa", "budget.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(ok ? 0 : 1);
