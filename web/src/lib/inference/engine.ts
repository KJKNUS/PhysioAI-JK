/**
 * Browser inference engine.
 *
 * Runs every trained model client-side via ONNX Runtime Web (WASM):
 *   - exercise ensemble: SVM + RF + XGBoost soft voting (raw features)
 *   - execution ensemble: expert-vs-patient execution quality (raw features)
 *   - GRU: temporal exercise recognition over a 32-frame window
 *     (standardised features)
 *   - autoencoder: form anomaly score (standardised features)
 *
 * Feature standardisation mirrors the Python pipeline exactly
 * (dataset-meta.json feature_mean / feature_std).
 */
import type { Tensor } from "onnxruntime-web";
import { FEATURE_DIM } from "@/lib/pose/spec";
import exerciseMetaJson from "@/lib/generated/model-meta/exercise_ensemble.json";
import executionMetaJson from "@/lib/generated/model-meta/execution_ensemble.json";
import gruMetaJson from "@/lib/generated/model-meta/exercise_gru.json";
import aeMetaJson from "@/lib/generated/model-meta/form_autoencoder.json";
import datasetMetaJson from "@/lib/generated/dataset-meta.json";

export interface EnsembleMeta {
  classes: string[];
  weights: Record<string, number>;
}

export interface EngineFrameResult {
  /** ensemble probability vector, EMA-smoothed, aligned to classes */
  exerciseProbs: number[];
  exerciseTop: string;
  exerciseConfidence: number;
  /** GRU window probability vector (null until the window fills) */
  gruProbs: number[] | null;
  /** probability that execution quality matches the expert cohort */
  expertProb: number;
  /** autoencoder reconstruction error + form score 0-100 */
  reconErr: number;
  formScore: number;
  latencyMs: number;
}

export class InferenceEngine {
  private ort: typeof import("onnxruntime-web") | null = null;
  private sessions: Record<string, import("onnxruntime-web").InferenceSession> = {};
  private mean: Float64Array;
  private std: Float64Array;
  private gruWindow: Float32Array[] = [];
  private emaExercise: number[] | null = null;
  private emaExpert: number | null = null;
  private emaAlpha = 0.25;
  private reconErrEma: number | null = null;
  readonly exerciseMeta = exerciseMetaJson as unknown as EnsembleMeta;
  readonly executionMeta = executionMetaJson as unknown as EnsembleMeta;
  readonly gruWindow_ = (gruMetaJson as { window: number }).window;
  readonly aeThreshold = (aeMetaJson as { threshold: number }).threshold;
  ready = false;

  constructor() {
    const ds = datasetMetaJson as { feature_mean: number[]; feature_std: number[] };
    this.mean = Float64Array.from(ds.feature_mean);
    this.std = Float64Array.from(ds.feature_std);
  }

  async init(onProgress?: (msg: string) => void) {
    if (this.ready) return;
    onProgress?.("loading onnx runtime");
    this.ort = await import("onnxruntime-web");
    this.ort.env.wasm.numThreads = 1; // single-thread keeps the main thread responsive
    this.ort.env.wasm.wasmPaths = "/ort/";

    const names = [
      "exercise_svm", "exercise_rf", "exercise_xgb",
      "execution_svm", "execution_rf", "execution_xgb",
      "exercise_gru", "form_autoencoder",
    ];
    let loaded = 0;
    const load = async (name: string) => {
      this.sessions[name] = await this.ort!.InferenceSession.create(`/models/${name}.onnx`, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
      loaded++;
      onProgress?.(`loading models (${Math.round((loaded / names.length) * 100)}%)`);
    };
    await Promise.all(names.map(load));
    this.ready = true;
    onProgress?.("models ready");
  }

  private tensor(features: Float64Array | Float32Array, dims: number[]): Tensor {
    const f32 = Float32Array.from(features);
    return new this.ort!.Tensor("float32", f32, dims);
  }

  /** Pick the [N, K] float32 probability tensor out of a session's outputs. */
  private probs(outputs: Record<string, Tensor>): Float32Array {
    for (const key of Object.keys(outputs)) {
      const t = outputs[key];
      if (t.type === "float32" && t.dims.length === 2) {
        return t.data as Float32Array;
      }
    }
    throw new Error("no probability tensor in outputs: " + Object.keys(outputs));
  }

  private async runEnsemble(prefix: string, meta: EnsembleMeta, raw: Float64Array): Promise<number[]> {
    const inputName = (base: string) => (base === "xgb" ? "features" : "input");
    const probs: number[][] = [];
    for (const base of ["svm", "rf", "xgb"]) {
      const out = await this.sessions[`${prefix}_${base}`].run({
        [inputName(base)]: this.tensor(raw, [1, FEATURE_DIM]),
      });
      const p = this.probs(out);
      probs.push(Array.from(p));
    }
    const K = meta.classes.length;
    const mix = new Array(K).fill(0);
    let wsum = 0;
    ["svm", "rf", "xgb"].forEach((base, i) => {
      const w = meta.weights[base] ?? 1 / 3;
      wsum += w;
      for (let k = 0; k < K; k++) mix[k] += w * (probs[i][k] ?? probs[i][probs[i].length - 1]);
    });
    return mix.map((v) => v / wsum);
  }

  private standardise(raw: Float64Array): Float32Array {
    const out = new Float32Array(FEATURE_DIM);
    for (let i = 0; i < FEATURE_DIM; i++) out[i] = (raw[i] - this.mean[i]) / this.std[i];
    return out;
  }

  reset() {
    this.gruWindow = [];
    this.emaExercise = null;
    this.emaExpert = null;
    this.reconErrEma = null;
  }

  async processFrame(raw: Float64Array, opts: { runGru?: boolean } = {}): Promise<EngineFrameResult> {
    if (!this.ready) throw new Error("engine not initialised");
    const t0 = performance.now();

    const exProbs = await this.runEnsemble("exercise", this.exerciseMeta, raw);
    this.emaExercise = this.emaExercise
      ? this.emaExercise.map((v, i) => v + this.emaAlpha * (exProbs[i] - v))
      : exProbs;

    const execProbs = await this.runEnsemble("execution", this.executionMeta, raw);
    const expert = execProbs[execProbs.length - 1] ?? execProbs[0];
    this.emaExpert = this.emaExpert === null ? expert : this.emaExpert + this.emaAlpha * (expert - this.emaExpert);

    const std = this.standardise(raw);
    const aeOut = await this.sessions["form_autoencoder"].run({
      features: this.tensor(std, [1, FEATURE_DIM]),
    });
    const rec = (Object.values(aeOut)[0].data as Float32Array);
    let se = 0;
    for (let i = 0; i < FEATURE_DIM; i++) se += (rec[i] - std[i]) ** 2;
    const reconErr = se / FEATURE_DIM;
    this.reconErrEma = this.reconErrEma === null
      ? reconErr
      : this.reconErrEma + 0.05 * (reconErr - this.reconErrEma);

    let gruProbs: number[] | null = null;
    if (opts.runGru !== false) {
      this.gruWindow.push(std);
      if (this.gruWindow.length > this.gruWindow_) this.gruWindow.shift();
      if (this.gruWindow.length === this.gruWindow_) {
        const flat = new Float64Array(this.gruWindow_ * FEATURE_DIM);
        this.gruWindow.forEach((f, t) => flat.set(f, t * FEATURE_DIM));
        const out = await this.sessions["exercise_gru"].run({
          features_window: this.tensor(flat, [1, this.gruWindow_, FEATURE_DIM]),
        });
        const logits = Object.values(out)[0].data as Float32Array;
        const maxLogit = Math.max(...logits);
        const exps = Array.from(logits, (l) => Math.exp(l - maxLogit));
        const z = exps.reduce((a, b) => a + b, 0);
        gruProbs = exps.map((e) => e / z);
      }
    }

    const smoothed = this.emaExercise!;
    let top = 0;
    for (let i = 1; i < smoothed.length; i++) if (smoothed[i] > smoothed[top]) top = i;

    // Score relative to this session's own typical reconstruction error, not a fixed
    // Kinect-expert threshold (real sessions run 8x-50x that fixed value depending on
    // camera/lighting/body, so a fixed threshold never fits everyone). The session
    // reference drifts toward the session's own EMA but stays clamped to the expert
    // floor and a generous multiple of it, so it can't drift to meaninglessness.
    const expertFloor = this.aeThreshold;
    const sessionRef = Math.min(Math.max(this.reconErrEma ?? expertFloor, expertFloor), expertFloor * 40);
    const ratio = reconErr / Math.max(sessionRef, 1e-9);
    const logRatio = Math.log10(Math.max(ratio, 1e-9));
    const score = 100 * (1 - Math.min(1, Math.max(0, logRatio / Math.log10(5))));

    return {
      exerciseProbs: smoothed,
      exerciseTop: this.exerciseMeta.classes[top],
      exerciseConfidence: smoothed[top],
      gruProbs,
      expertProb: this.emaExpert!,
      reconErr,
      formScore: Math.round(Math.min(100, Math.max(0, score))),
      latencyMs: performance.now() - t0,
    };
  }
}
