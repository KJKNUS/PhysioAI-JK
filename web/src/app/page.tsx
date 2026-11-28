"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Camera, Activity, Database, BrainCircuit, LineChart,
  ArrowRight, Layers, Radar, ShieldCheck, Upload, FileVideo,
} from "lucide-react";
import { loadSessions } from "@/lib/session/store";
import metrics from "@/lib/generated/metrics.json";

const m = metrics as {
  exercise?: { test?: { accuracy: number } };
  execution?: { test?: { accuracy: number; roc_auc?: number } };
  gru_exercise?: { test?: { accuracy: number } };
  autoencoder_form?: { frame_auc_expert_vs_patient: number; sequence_auc_expert_vs_patient: number };
};

export default function Dashboard() {
  const [stats, setStats] = useState({ sessions: 0, reps: 0, minutes: 0 });
  useEffect(() => {
    const all = loadSessions();
    setStats({
      sessions: all.length,
      reps: all.reduce((a, s) => a + s.reps.reduce((b, r) => b + r.count, 0), 0),
      minutes: Math.round(all.reduce((a, s) => a + s.durationSec, 0) / 60),
    });
  }, []);

  const cards = [
    {
      icon: Layers,
      title: "8 rehabilitation exercises",
      body: "Recognised in real time from the KIMORE clinical dataset - arm elevation, trunk lean, rotation, forward push and squat.",
    },
    {
      icon: FileVideo,
      title: "Video upload & posture checking",
      body: "Upload your own exercise videos for frame-by-frame posture checking, rep counting, and full clinical assessment reports.",
    },
    {
      icon: Radar,
      title: "Adaptive rep counting",
      body: "Hysteresis state machine over joint angles with per-user range calibration and noise rejection.",
    },
    {
      icon: ShieldCheck,
      title: "Form assessment & anomaly scoring",
      body: "Unsupervised autoencoder flags deviations from expert kinematics; ensemble judges execution quality.",
    },
  ];

  return (
    <div className="space-y-10">
      {/* hero */}
      <section className="card-strong p-8 sm:p-12 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 size-72 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 size-72 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="relative max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-700">
            <span className="live-dot size-1.5 rounded-full bg-emerald-400" />
            On-device ML · nothing leaves your camera
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight">
            Your AI physiotherapy <span className="text-gradient">movement coach</span>
          </h1>
          <p className="text-zinc-600 text-lg max-w-2xl">
            PhysioAI watches your posture through a webcam, recognises which
            rehabilitation exercise you are performing, counts your repetitions,
            scores your form against expert kinematics and coaches you with
            live corrective feedback.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/session"
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 shadow-sm"
            >
              <Camera className="size-4" /> Start live camera
            </Link>
            <Link
              href="/session?mode=upload"
              className="flex items-center gap-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 px-5 py-2.5 text-sm font-semibold hover:bg-indigo-100 transition-colors shadow-2xs"
            >
              <Upload className="size-4" /> Upload video to check
            </Link>
            <Link
              href="/library"
              className="flex items-center gap-2 rounded-xl border border-zinc-300 px-5 py-2.5 text-sm text-zinc-800 hover:bg-zinc-100"
            >
              Browse exercises <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* stats row */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Sessions completed", value: stats.sessions, icon: Activity },
          { label: "Reps counted", value: stats.reps, icon: LineChart },
          { label: "Minutes trained", value: stats.minutes, icon: Camera },
          { label: "Models on-device", value: 8, icon: BrainCircuit },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="card p-4 flex items-center gap-3">
            <span className="grid place-items-center size-9 rounded-lg bg-zinc-100 text-emerald-700">
              <Icon className="size-4" />
            </span>
            <div>
              <div className="text-xl font-semibold tabular-nums">{value}</div>
              <div className="text-[11px] text-zinc-600">{label}</div>
            </div>
          </div>
        ))}
      </section>

      {/* capability cards */}
      <section className="grid sm:grid-cols-2 gap-4">
        {cards.map(({ icon: Icon, title, body }) => (
          <div key={title} className="card p-5 space-y-2 hover:border-zinc-300 transition-colors">
            <span className="inline-grid place-items-center size-9 rounded-lg bg-gradient-to-br from-emerald-400/20 to-cyan-400/20 text-emerald-700">
              <Icon className="size-4" />
            </span>
            <h3 className="font-medium text-zinc-900">{title}</h3>
            <p className="text-sm text-zinc-700 leading-relaxed">{body}</p>
          </div>
        ))}
      </section>

      {/* benchmark strip */}
      <section className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-zinc-800">Benchmark · held-out test subjects (never seen in training)</h3>
          <Link href="/about" className="text-xs text-emerald-600 hover:underline flex items-center gap-1">
            Full evaluation <ArrowRight className="size-3" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {[
            { v: m.exercise?.test?.accuracy, label: "Exercise ensemble acc." },
            { v: m.gru_exercise?.test?.accuracy, label: "GRU temporal acc." },
            { v: m.execution?.test?.accuracy, label: "Execution quality acc." },
            { v: m.autoencoder_form?.sequence_auc_expert_vs_patient, label: "Form anomaly AUC" },
          ].map(({ v, label }) => (
            <div key={label} className="rounded-xl bg-zinc-100 p-3">
              <div className="text-2xl font-bold text-gradient tabular-nums">
                {v !== undefined ? `${(v * 100).toFixed(1)}%` : "—"}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-600 mt-1">{label}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
