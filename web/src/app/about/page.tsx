"use client";

import {
  Database, BrainCircuit, Workflow, ClipboardCheck, Cpu, GitBranch,
} from "lucide-react";
import metrics from "@/lib/generated/metrics.json";

const m = metrics as Record<string, Record<string, unknown>>;

const num = (v: unknown, digits = 1) =>
  typeof v === "number" ? `${(v * 100).toFixed(digits)}%` : "—";

const ASPECTS = [
  {
    title: "1 · Supervised + unsupervised learning",
    icon: ClipboardCheck,
    points: [
      "Supervised: exercise classification (8 classes) and execution-quality classification (expert vs patient) with subject-level splits.",
      "Unsupervised: deep autoencoder trained only on expert executions — reconstruction error is the form-anomaly score.",
    ],
  },
  {
    title: "2 · Machine learning + deep learning",
    icon: BrainCircuit,
    points: [
      "Classical ML: RBF-SVM, Random Forest, XGBoost on 66 kinematic features (15 joint angles + normalised 3D coordinates).",
      "Deep learning: 2-layer GRU over 32-frame windows for temporal recognition; deep MLP autoencoder for anomaly detection.",
    ],
  },
  {
    title: "3 · Hybrid ML / ensemble",
    icon: GitBranch,
    points: [
      "Soft-voting ensemble (SVM + RF + XGBoost) with validation-F1-derived weights, executed identically in Python and the browser.",
      "Hybrid pipeline: geometric feature engineering feeding learned models, plus rule-based coaching layered on model output.",
    ],
  },
  {
    title: "4 · Intelligent sensing & sense-making",
    icon: Cpu,
    points: [
      "Real-time webcam sensing via MediaPipe Pose Landmarker (33 3D landmarks, on-device).",
      "Sense-making: canonical joint mapping, angle extraction, temporal smoothing, adaptive rep counting and live cue generation.",
    ],
  },
];

const PIPELINE = [
  { step: "Webcam stream", detail: "getUserMedia, mirrored preview, ~30 fps" },
  { step: "Pose sensing", detail: "MediaPipe Pose Landmarker (WASM/GPU) → 33 world landmarks" },
  { step: "Canonicalisation", detail: "17-joint canonical frame, auto-orientation (y-up, subject-right)" },
  { step: "Feature extraction", detail: "15 joint angles + 51 normalised coords — parity-checked vs Python" },
  { step: "Model inference", detail: "ONNX Runtime Web: 2×(SVM+RF+XGB ensembles), GRU, autoencoder" },
  { step: "Sense-making", detail: "EMA smoothing, adaptive rep counting, rule engine, speech cues" },
];

export default function AboutPage() {
  const ex = m.exercise as { test?: { accuracy: number; macro_f1: number } } | undefined;
  const exec_ = m.execution as { test?: { accuracy: number; macro_f1: number; roc_auc?: number } } | undefined;
  const gru = m.gru_exercise as { test?: { accuracy: number; macro_f1: number } } | undefined;
  const ae = m.autoencoder_form as { frame_auc_expert_vs_patient?: number; sequence_auc_expert_vs_patient?: number } | undefined;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">About PhysioAI</h1>
        <p className="text-sm text-zinc-700 max-w-3xl">
          PhysioAI is a pattern-recognition system for physiotherapy exercise
          monitoring: it recognises the exercise being performed, counts
          repetitions, and assesses movement quality against expert kinematics —
          entirely on-device in the browser. Built for the NUS-ISS Graduate
          Certificate in Pattern Recognition Systems practice module.
        </p>
      </div>

      {/* module aspects */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Module requirement coverage — all four aspects</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {ASPECTS.map(({ title, icon: Icon, points }) => (
            <div key={title} className="card p-5 space-y-2.5">
              <h3 className="font-medium text-zinc-900 flex items-center gap-2">
                <Icon className="size-4 text-emerald-700" /> {title}
              </h3>
              <ul className="space-y-1.5">
                {points.map((p) => (
                  <li key={p} className="text-xs text-zinc-600 leading-relaxed flex gap-2">
                    <span className="text-emerald-600 mt-1.5 size-1 rounded-full bg-emerald-400 shrink-0" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* architecture */}
      <section>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Workflow className="size-4 text-emerald-700" /> Live inference pipeline
        </h2>
        <div className="card p-5">
          <ol className="relative border-l border-zinc-200 ml-3 space-y-5">
            {PIPELINE.map((p, i) => (
              <li key={p.step} className="ml-5">
                <span className="absolute -left-[9px] grid place-items-center size-[18px] rounded-full bg-emerald-400/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-700">
                  {i + 1}
                </span>
                <p className="text-sm font-medium text-zinc-800">{p.step}</p>
                <p className="text-xs text-zinc-600">{p.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* evaluation */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Evaluation (held-out test subjects)</h2>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm min-w-[540px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-zinc-600 border-b border-zinc-200">
                <th className="px-4 py-2.5">Model</th>
                <th className="px-4 py-2.5">Task</th>
                <th className="px-4 py-2.5">Accuracy</th>
                <th className="px-4 py-2.5">Macro F1</th>
                <th className="px-4 py-2.5">AUC</th>
              </tr>
            </thead>
            <tbody className="text-zinc-700">
              <tr className="border-b border-zinc-200">
                <td className="px-4 py-2.5 font-mono text-xs">SVM+RF+XGB ensemble</td>
                <td className="px-4 py-2.5 text-xs text-zinc-600">Exercise classification (8-class)</td>
                <td className="px-4 py-2.5 tabular-nums text-emerald-700">{num(ex?.test?.accuracy)}</td>
                <td className="px-4 py-2.5 tabular-nums">{num(ex?.test?.macro_f1)}</td>
                <td className="px-4 py-2.5 text-zinc-600">—</td>
              </tr>
              <tr className="border-b border-zinc-200">
                <td className="px-4 py-2.5 font-mono text-xs">GRU (temporal)</td>
                <td className="px-4 py-2.5 text-xs text-zinc-600">Exercise recognition (windows)</td>
                <td className="px-4 py-2.5 tabular-nums text-emerald-700">{num(gru?.test?.accuracy)}</td>
                <td className="px-4 py-2.5 tabular-nums">{num(gru?.test?.macro_f1)}</td>
                <td className="px-4 py-2.5 text-zinc-600">—</td>
              </tr>
              <tr className="border-b border-zinc-200">
                <td className="px-4 py-2.5 font-mono text-xs">SVM+RF+XGB ensemble</td>
                <td className="px-4 py-2.5 text-xs text-zinc-600">Execution quality (expert vs patient)</td>
                <td className="px-4 py-2.5 tabular-nums text-emerald-700">{num(exec_?.test?.accuracy)}</td>
                <td className="px-4 py-2.5 tabular-nums">{num(exec_?.test?.macro_f1)}</td>
                <td className="px-4 py-2.5 tabular-nums">{num(exec_?.test?.roc_auc)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-xs">MLP autoencoder</td>
                <td className="px-4 py-2.5 text-xs text-zinc-600">Form anomaly detection</td>
                <td className="px-4 py-2.5 text-zinc-600">—</td>
                <td className="px-4 py-2.5 text-zinc-600">—</td>
                <td className="px-4 py-2.5 tabular-nums text-emerald-700">
                  {num(ae?.sequence_auc_expert_vs_patient)}
                  <span className="text-[10px] text-zinc-600 ml-1">(seq)</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-zinc-600 mt-2">
          All metrics computed on frames/sequences from subjects never seen
          during training or threshold calibration.
        </p>
      </section>

      {/* evidence figures */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Evidence pack — figures from the evaluation report</h2>
        <p className="text-xs text-zinc-600 mb-3">
          Full report with interpretation: <code className="font-mono text-emerald-700">docs/EVALUATION.md</code> (auto-generated from
          training metrics). Figures regenerate with every training run via <code className="font-mono text-emerald-700">physio.plots</code>.
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          {[
            { src: "/figures/fig2_confusion_exercise.png", caption: "Aspect 1 · supervised: exercise classification confusion matrix (test subjects)" },
            { src: "/figures/fig3_confusion_execution.png", caption: "Aspect 1 · supervised: execution quality (expert vs patient)" },
            { src: "/figures/fig7_autoencoder.png", caption: "Aspect 1 · unsupervised: form-anomaly error distributions + ROC" },
            { src: "/figures/fig4_confusion_gru.png", caption: "Aspect 2 · deep learning: GRU temporal recognition" },
            { src: "/figures/fig5_base_vs_ensemble.png", caption: "Aspect 3 · ensemble: base learners vs soft-voting ensemble" },
            { src: "/figures/fig6_roc_execution.png", caption: "Aspect 3 · ensemble ROC curves (base models vs ensemble)" },
            { src: "/figures/fig9_kinematic_heatmap.png", caption: "Aspect 4 · sense-making: kinematic profiles used to verify exercise identities" },
            { src: "/figures/fig10_parity.png", caption: "Aspect 4 · sensing contract: Python ↔ TypeScript feature parity" },
            { src: "/figures/fig11_gru_training.png", caption: "Training evidence · GRU learning curves (loss + validation accuracy per epoch)" },
            { src: "/figures/fig8_ae_loss.png", caption: "Training evidence · autoencoder validation loss" },
          ].map(({ src, caption }) => (
            <figure key={src} className="card p-3 space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={caption} className="w-full rounded-lg" loading="lazy" />
              <figcaption className="text-[11px] text-zinc-600">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* dataset */}
      <section>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Database className="size-4 text-emerald-700" /> Dataset
        </h2>
        <div className="card p-5 space-y-2 text-sm text-zinc-700">
          <p>
            <span className="text-zinc-800 font-medium">KIMORE</span> (KInematic assessment of
            MOvement and clinical scores for REhabilitation) — Capecci et al.,
            IEEE TNSRE 2019. 78 subjects (44 healthy, 34 patients with stroke,
            Parkinson&apos;s or low-back pain) performing 5 physician-selected
            rehabilitation exercises, 2,806 repetitions recorded with Kinect v2.
          </p>
          <p>
            We use the segmented skeleton release from the EGCN benchmark (Yu
            et al., IJCAI 2022), which splits the lateral exercises into
            left/right variants (8 classes). Cohort labels (expert / non-expert /
            patient) provide the execution-quality supervision; exercise
            identities were re-verified from kinematic profiles during this
            project.
          </p>
        </div>
      </section>
    </div>
  );
}
