import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

// Compile just the pure counting modules; no camera or browser is required.
const dir = mkdtempSync(join(tmpdir(), "physio-demo-test-"));
try {
  for (const name of ["exercises", "repcounter", "proposal-demo"]) {
    const source = readFileSync(new URL("../src/lib/pose/" + name + ".ts", import.meta.url), "utf8");
    writeFileSync(join(dir, name + ".js"), ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText);
  }
  const { DemoCounter, hasDemoTracking } = createRequire(import.meta.url)(join(dir, "proposal-demo.js"));
  let time = 0;
  const hold = (counter, left, right, frames = 12) => {
    let output;
    for (let i = 0; i < frames; i++) output = counter.update(left, right, time += 100);
    return output;
  };
  const counter = new DemoCounter();
  hold(counter, 160, 160);
  hold(counter, 20, 20);
  assert.equal(counter.reps, 0, "Starting overhead must not count a partial repetition");
  hold(counter, 160, 20);
  hold(counter, 20, 20);
  assert.equal(counter.reps, 0, "Raising only one arm must not count");
  hold(counter, 160, 160);
  hold(counter, 20, 160);
  assert.equal(counter.reps, 0, "Both arms must return before counting");
  hold(counter, 20, 20);
  assert.equal(counter.reps, 1, "A complete bilateral movement counts once");
  hold(counter, 20, 20);
  assert.equal(counter.reps, 1, "Holding the resting position must not add counts");
  hold(counter, 160, 160);
  counter.interrupt();
  hold(counter, 20, 20);
  assert.equal(counter.reps, 1, "Tracking interruption must discard the incomplete cycle");
  hold(counter, 160, 160);
  time += 1000;
  hold(counter, 20, 20);
  assert.equal(counter.reps, 1, "A long frame gap must also discard the incomplete cycle");
  counter.reset();
  assert.equal(counter.reps, 0);
  hold(counter, 160, 160);
  hold(counter, 20, 20);
  assert.equal(counter.reps, 0, "Reset requires a new resting pose");
  hold(counter, 160, 160);
  hold(counter, 20, 20);
  assert.equal(counter.reps, 1, "Counting works again after reset");
  const pose = {
    image: Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 })),
    world: Array.from({ length: 33 }, () => ({ x: 0.1, y: 0.1, z: 0.1 })),
  };
  assert.equal(hasDemoTracking(pose), true);
  pose.image[15].visibility = 0.1;
  assert.equal(hasDemoTracking(pose), false, "Occluded hands must suspend counting");
  pose.image[15].visibility = 0.99;
  pose.image[15].x = 1.2;
  assert.equal(hasDemoTracking(pose), false, "Off-screen hands must suspend counting");
  console.log("PASS: complete reps, unilateral movement, partial cycles, reset, tracking loss and frame gaps.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
