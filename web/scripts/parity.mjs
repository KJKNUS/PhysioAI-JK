/**
 * CLI feature-parity check: runs the REAL TypeScript feature extraction
 * (the same code the browser uses) against the Python-generated golden
 * samples, and writes training/reports/figures/parity.json for the
 * evaluation report figure.
 *
 * Run from web/:  npx tsx scripts/parity.mjs
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { computeFeatures } from "../src/lib/pose/features.ts";
import { FEATURE_DIM } from "../src/lib/pose/spec.ts";
import golden from "../src/lib/generated/golden.json" with { type: "json" };

const here = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(here, "..", "..", "training", "reports", "figures", "parity.json");

const samples = golden.samples.map((s) => {
  const flat = new Float64Array(s.joints.length * 3);
  s.joints.forEach((j, i) => flat.set(j, i * 3));
  const ts = computeFeatures(flat);
  let maxDiff = 0;
  for (let i = 0; i < FEATURE_DIM; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(ts[i] - s.features[i]));
  }
  return { source: s.source, frame: s.frame, max_diff: Number(maxDiff.toPrecision(4)), pass: maxDiff < 1e-4 };
});

const allPass = samples.every((s) => s.pass);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({
  checked_at: new Date().toISOString(),
  feature_dim: FEATURE_DIM,
  tolerance: 1e-4,
  all_pass: allPass,
  samples,
}, null, 1));

console.table(samples);
console.log(allPass ? "PARITY: PASS" : "PARITY: FAIL");
process.exit(allPass ? 0 : 1);
