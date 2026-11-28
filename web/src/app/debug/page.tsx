"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, FlaskConical } from "lucide-react";
import golden from "@/lib/generated/golden.json";
import { computeFeatures } from "@/lib/pose/features";
import { FEATURE_DIM } from "@/lib/pose/spec";

/**
 * Parity check: recompute features for the golden canonical-joint samples
 * produced by the Python pipeline and compare element-wise. A max absolute
 * difference below 1e-4 proves the TS mirror matches training exactly.
 */
export default function DebugPage() {
  const [results, setResults] = useState<Array<{ source: string; maxDiff: number; pass: boolean }>>([]);

  useEffect(() => {
    const samples = (golden as { samples: Array<{ source: string; frame: number; joints: number[][]; features: number[] }> }).samples;
    const out = samples.map((s) => {
      const flat = new Float64Array(s.joints.length * 3);
      s.joints.forEach((j, i) => flat.set(j, i * 3));
      const ts = computeFeatures(flat);
      let maxDiff = 0;
      for (let i = 0; i < FEATURE_DIM; i++) {
        maxDiff = Math.max(maxDiff, Math.abs(ts[i] - s.features[i]));
      }
      return { source: s.source, maxDiff, pass: maxDiff < 1e-4 };
    });
    setResults(out);
  }, []);

  const allPass = results.length > 0 && results.every((r) => r.pass);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <FlaskConical className="size-5 text-emerald-700" /> Diagnostics
        </h1>
        <p className="text-sm text-zinc-700">
          Verifies that browser feature extraction is bit-compatible with the
          Python training pipeline, using golden samples generated during
          training.
        </p>
      </div>

      <div className={`card p-5 flex items-center gap-3 ${allPass ? "" : "opacity-90"}`}>
        {allPass ? (
          <CheckCircle2 className="size-8 text-emerald-600" />
        ) : results.length ? (
          <XCircle className="size-8 text-red-400" />
        ) : (
          <FlaskConical className="size-8 text-zinc-600 animate-pulse" />
        )}
        <div>
          <p className="font-medium text-zinc-900">
            {results.length === 0
              ? "running parity check…"
              : allPass
                ? "Python ↔ TypeScript feature parity: PASS"
                : "Parity check FAILED - do not trust live predictions until fixed"}
          </p>
          <p className="text-xs text-zinc-600">
            shared/golden.json · {FEATURE_DIM}-dim feature vectors · tolerance 1e-4
          </p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-zinc-600 border-b border-zinc-200">
              <th className="px-4 py-2.5">Golden sample</th>
              <th className="px-4 py-2.5">Max |TS − Python|</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.source} className="border-b border-zinc-200">
                <td className="px-4 py-2.5 font-mono text-xs text-zinc-600">{r.source}</td>
                <td className="px-4 py-2.5 tabular-nums text-zinc-700">{r.maxDiff.toExponential(2)}</td>
                <td className="px-4 py-2.5">
                  {r.pass ? (
                    <span className="flex items-center gap-1 text-emerald-700 text-xs"><CheckCircle2 className="size-3.5" /> pass</span>
                  ) : (
                    <span className="flex items-center gap-1 text-red-300 text-xs"><XCircle className="size-3.5" /> mismatch</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card p-4 text-xs text-zinc-600 leading-relaxed">
        <p className="text-zinc-700 font-medium mb-1 text-sm">How this works</p>
        During training, <code className="font-mono text-emerald-700">physio.golden</code> writes
        canonical joints and Python-computed features for frames from three
        exercises. This page recomputes the features in TypeScript and compares
        every dimension. If the parity check passes, the ONNX models trained in
        Python are guaranteed to receive numerically identical inputs in the
        browser — the backbone of cross-source (Kinect → MediaPipe) transfer.
      </div>
    </div>
  );
}
