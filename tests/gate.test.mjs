import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

test("gate blocks missing, malformed and ambiguous reviews", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("../skills/video/scripts/gate.mjs", import.meta.url));
  const qa = path.join(dir, "qa");
  function check(status) {
    const run = spawnSync(process.execPath, [script, "--dir", dir], { encoding: "utf8" });
    assert.equal(run.status, status === "READY" ? 0 : 1);
    assert.equal(JSON.parse(fs.readFileSync(path.join(qa, "gate.json"))).status, status);
  }
  check("BLOCKED");
  fs.writeFileSync(path.join(qa, "storyboard-accepted.json"), '{"accepted":true}');
  fs.writeFileSync(path.join(qa, "report.json"), '{"ok":true}');
  for (const review of ["Verdict: PASSING", "## Verdict\nPASS | FAIL", "Verdict: PASS\nVerdict: FAIL"]) {
    fs.writeFileSync(path.join(qa, "visual-review.md"), review);
    check("BLOCKED");
  }
  fs.writeFileSync(path.join(qa, "visual-review.md"), "## Verdict\nPASS\n\n## Notes");
  check("READY");
  fs.writeFileSync(path.join(qa, "report.json"), "{");
  check("BLOCKED");
});

test("shipping replaces stale success reports even for missing files and malformed scenes", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video project "))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const script = fileURLToPath(new URL("../skills/video/scripts/ship.mjs", import.meta.url))
  const qa = path.join(dir, "qa")
  fs.mkdirSync(qa)
  for (const board of ["{", '{"scenes":[null]}', '{"scenes":[{"id":1,"durationSec":1},{"id":1,"durationSec":1}]}']) {
    for (const file of ["report.json", "budget.json"]) fs.writeFileSync(path.join(qa, file), '{"ok":true}')
    fs.writeFileSync(path.join(dir, "storyboard.json"), board)
    const run = spawnSync(process.execPath, [script, "--dir", dir], { encoding: "utf8" })
    assert.equal(run.status, 1)
    for (const file of ["report.json", "budget.json"]) {
      assert.equal(JSON.parse(fs.readFileSync(path.join(qa, file))).ok, false)
    }
  }
})
