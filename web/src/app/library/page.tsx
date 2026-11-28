"use client";

import Link from "next/link";
import { Camera, CheckCircle2, Sparkles } from "lucide-react";
import { EXERCISES } from "@/lib/pose/exercises";

export default function LibraryPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Exercise Library</h1>
        <p className="text-sm text-zinc-700">
          The eight exercises the models were trained on (from the KIMORE
          rehabilitation dataset), plus two rule-based extras that show how the
          platform extends beyond the training data.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {EXERCISES.map((ex) => (
          <div key={ex.id} className="card p-5 space-y-3">
            {/* posture reference — shows the exact movement the system recognises */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/exercises/${ex.id}.png`}
                alt={`How to perform ${ex.name}: start position and movement`}
                className="w-full h-auto"
                loading="lazy"
              />
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-zinc-900">{ex.name}</h2>
                <p className="text-xs text-zinc-600">{ex.short}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] uppercase tracking-wider ${
                  ex.source === "dataset"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-zinc-100 text-zinc-600 border border-zinc-200"
                }`}
              >
                {ex.source === "dataset" ? (
                  <span className="flex items-center gap-1">
                    <Sparkles className="size-3" /> learned model
                  </span>
                ) : (
                  "rule-based"
                )}
              </span>
            </div>

            <p className="text-sm text-zinc-700 leading-relaxed">{ex.description}</p>

            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">Coaching cues</p>
              <ul className="space-y-1">
                {ex.cues.map((c) => (
                  <li key={c} className="flex items-start gap-2 text-xs text-zinc-700">
                    <CheckCircle2 className="size-3.5 mt-0.5 text-emerald-600 shrink-0" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-600 pt-1 border-t border-zinc-200">
              <span>
                Rep signal: <span className="text-zinc-700 font-mono">{ex.repSignal}</span>
              </span>
              <span>
                Range: <span className="text-zinc-700 font-mono">{ex.repRange[0]}–{ex.repRange[1]}°</span>
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-700">
          Ready to try one? The classifier will auto-detect which exercise
          you&apos;re doing, or pick one manually.
        </p>
        <Link
          href="/session"
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 px-4 py-2 text-sm font-semibold text-white"
        >
          <Camera className="size-4" /> Start session
        </Link>
      </div>
    </div>
  );
}
