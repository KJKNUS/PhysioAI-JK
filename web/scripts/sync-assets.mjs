/**
 * Sync training artifacts + shared specs + runtime wasm files into the web app.
 * Run after every training run:  npm run sync
 */
import { cpSync, mkdirSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const web = resolve(root, "web");

// Find node_modules (check web/node_modules then root/node_modules)
function findNodeModulePath(subpath) {
  const local = resolve(web, "node_modules", subpath);
  if (existsSync(local)) return local;
  const hoisted = resolve(root, "node_modules", subpath);
  if (existsSync(hoisted)) return hoisted;
  return local;
}

const pairs = [
  // shared spec + golden parity samples (imported by TS)
  ["shared/features-spec.json", "web/src/lib/generated/features-spec.json"],
  ["shared/golden.json", "web/src/lib/generated/golden.json"],
  // model metadata (classes, weights, thresholds, normalization stats)
  ["training/models", "web/src/lib/generated/model-meta"],
  // evaluation metrics for the about page
  ["training/reports/metrics.json", "web/src/lib/generated/metrics.json"],
  // dataset stats (feature mean/std for standardisation)
  ["training/data/processed/meta.json", "web/src/lib/generated/dataset-meta.json"],
  // onnx models served statically
  ["training/models", "web/public/models"],
  // onnxruntime wasm runtime
  [findNodeModulePath("onnxruntime-web/dist"), "web/public/ort", true],
  // evaluation figures for the about page
  ["training/reports/figures", "web/public/figures"],
  // mediapipe vision wasm runtime
  [findNodeModulePath("@mediapipe/tasks-vision/wasm"), "web/public/mediapipe/wasm", true],
];

for (const [src, dst, isDirectPath] of pairs) {
  const from = isDirectPath ? src : resolve(root, src);
  const to = resolve(root, dst);
  if (!existsSync(from)) {
    console.warn(`skip (missing): ${src}`);
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, {
    recursive: true,
    filter: (s) => {
      if (/model-meta/.test(to)) return s.endsWith(".json") || !s.includes(".");
      if (/public\/models/.test(to)) return s.endsWith(".onnx") || !s.includes(".");
      if (/public\/figures/.test(to)) return s.endsWith(".png") || !s.includes(".");
      if (/public\/ort/.test(to)) return /\.(wasm|mjs)$/.test(s) || !s.includes(".");
      return true;
    },
  });
  console.log(`synced ${src} -> ${dst}`);
}

// Download MediaPipe pose landmarker task files if not present
const TASK_MODELS = [
  {
    name: "pose_landmarker_lite.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task",
  },
  {
    name: "pose_landmarker_full.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
  },
];

const modelsDir = resolve(web, "public/models");
mkdirSync(modelsDir, { recursive: true });

for (const { name, url } of TASK_MODELS) {
  const dest = resolve(modelsDir, name);
  if (!existsSync(dest)) {
    console.log(`Downloading ${name} from Google storage...`);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
      const buf = Buffer.from(await resp.arrayBuffer());
      writeFileSync(dest, buf);
      console.log(`Downloaded ${name} (${(buf.length / 1024 / 1024).toFixed(1)} MB)`);
    } catch (e) {
      console.warn(`Failed to download ${name}:`, e.message);
    }
  }
}

// list what we got for a quick sanity check
const models = existsSync(modelsDir)
  ? readdirSync(modelsDir).filter((f) => f.endsWith(".onnx") || f.endsWith(".task"))
  : [];
console.log("\nModels available:", models.length ? models.join(", ") : "NONE - run training or sync first");
