"use client";

import { AlertTriangle, Info, Gauge as GaugeIcon } from "lucide-react";
import { EXERCISE_BY_ID, RAW_LABEL_TO_EXERCISE_ID } from "@/lib/pose/exercises";

export function Gauge({
  value,
  label,
  sublabel,
}: {
  value: number; // 0-100
  label: string;
  sublabel?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const color =
    clamped >= 75 ? "#34d399" : clamped >= 50 ? "#fbbf24" : "#f87171";
  const angle = (clamped / 100) * 180;
  const cx = 60, cy = 60, r = 46;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 120 72" className="w-40">
        <path
          d="M 14 60 A 46 46 0 0 1 106 60"
          fill="none" stroke="#e4e4e7" strokeWidth="9" strokeLinecap="round"
        />
        <path
          d="M 14 60 A 46 46 0 0 1 106 60"
          fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * 144.5} 999`}
          style={{ transition: "stroke-dasharray 0.4s ease, stroke 0.4s ease" }}
        />
        <line
          x1={cx} y1={cy} x2={cx - r} y2={cy} stroke={color} strokeWidth="2.5" strokeLinecap="round"
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: `${cx}px ${cy}px`,
            transition: "transform 0.4s ease, stroke 0.4s ease",
          }}
        />
        <circle cx={cx} cy={cy} r="4" fill={color} style={{ transition: "fill 0.4s ease" }} />
        <text x={cx} y={cy - 12} textAnchor="middle" className="fill-zinc-900" fontSize="17" fontWeight="700">
          {Math.round(clamped)}
        </text>
      </svg>
      <div className="flex items-center gap-1.5 text-xs text-zinc-600">
        <GaugeIcon className="size-3.5" />
        {label}
        {sublabel && <span className="text-zinc-600">· {sublabel}</span>}
      </div>
    </div>
  );
}

export function ProbBars({
  probs,
  classes,
  top,
}: {
  probs: number[];
  classes: string[];
  top?: number;
}) {
  const pretty = (id: string) => {
    const exId = RAW_LABEL_TO_EXERCISE_ID[id];
    return EXERCISE_BY_ID[exId]?.name
      ?? id.replace(/_(left|right|center)$/, "").replaceAll("_", " ");
  };
  return (
    <div className="space-y-1.5">
      {classes
        .map((c, i) => ({ c, p: probs[i] ?? 0, i }))
        .sort((a, b) => b.p - a.p)
        .slice(0, 5)
        .map(({ c, p, i }) => (
          <div key={c} className="flex items-center gap-2">
            <span className={`w-36 truncate text-xs ${i === top ? "text-emerald-700" : "text-zinc-600"}`}>
              {pretty(c)}
            </span>
            <div className="flex-1 h-2 rounded-full bg-zinc-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${i === top ? "bg-gradient-to-r from-indigo-500 to-violet-500" : "bg-zinc-300"}`}
                style={{ width: `${Math.min(100, p * 100)}%`, transition: "width 0.3s ease" }}
              />
            </div>
            <span className="w-10 text-right text-xs tabular-nums text-zinc-600">
              {(p * 100).toFixed(0)}%
            </span>
          </div>
        ))}
    </div>
  );
}

export function CueList({ cues }: { cues: Array<{ id: string; message: string; severity: string; tMs: number }> }) {
  if (!cues.length) {
    return (
      <p className="text-xs text-zinc-600 italic">
        No coaching cues - form looks clean.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {cues.slice(0, 4).map((c) => (
        <li
          key={c.id + c.tMs}
          className={`flex items-start gap-2 text-xs rounded-lg px-3 py-2 ${
            c.severity === "warn"
              ? "bg-amber-400/10 text-amber-700 border border-amber-400/20"
              : "bg-indigo-50 text-indigo-700 border border-indigo-200"
          }`}
        >
          {c.severity === "warn" ? (
            <AlertTriangle className="size-3.5 mt-0.5 shrink-0" />
          ) : (
            <Info className="size-3.5 mt-0.5 shrink-0" />
          )}
          {c.message}
        </li>
      ))}
    </ul>
  );
}

export function StatPill({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="card px-3 py-2 text-center">
      <div className={`text-lg font-semibold tabular-nums ${accent ? "text-emerald-700" : "text-zinc-900"}`}>
        {value}
      </div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-600">{label}</div>
    </div>
  );
}

export function PostureVerdictBanner({
  formScore,
  expertProb,
  activeCuesCount = 0,
}: {
  formScore: number;
  expertProb: number;
  activeCuesCount?: number;
}) {
  let status: "correct" | "warning" | "error" = "correct";
  let title = "Correct Posture & Clean Form";
  let description = "Kinematics align closely with expert rehabilitation execution.";
  let bgClass = "bg-emerald-500/10 border-emerald-500/30 text-emerald-800";
  let badgeClass = "bg-emerald-600 text-white";

  if (formScore < 50 || activeCuesCount >= 2) {
    status = "error";
    title = "Posture Deviation Detected";
    description = "Significant movement deviations flagged against expert kinematics.";
    bgClass = "bg-rose-500/10 border-rose-500/30 text-rose-800";
    badgeClass = "bg-rose-600 text-white";
  } else if (formScore < 75 || expertProb < 0.6 || activeCuesCount === 1) {
    status = "warning";
    title = "Moderate Form — Minor Deviations";
    description = "Check coaching cues to refine joint alignment and symmetry.";
    bgClass = "bg-amber-500/10 border-amber-500/30 text-amber-800";
    badgeClass = "bg-amber-600 text-white";
  }

  return (
    <div className={`rounded-xl border p-3.5 transition-all ${bgClass}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${badgeClass}`}>
            {status === "correct" ? "PASS · GOOD FORM" : status === "warning" ? "ATTENTION" : "FORM ERROR"}
          </span>
          <h4 className="font-semibold text-sm">{title}</h4>
        </div>
        <div className="text-xs font-semibold tabular-nums">
          Score: {formScore}/100
        </div>
      </div>
      <p className="text-xs mt-1 opacity-90 leading-relaxed">{description}</p>
    </div>
  );
}

export interface TimestampedCue {
  id: string;
  message: string;
  severity: "warn" | "info";
  timeSec: number;
}

export function TimestampedCueLog({
  cues,
  onSeek,
}: {
  cues: TimestampedCue[];
  onSeek?: (seconds: number) => void;
}) {
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (!cues.length) {
    return (
      <div className="p-4 text-center text-xs text-zinc-500 italic bg-zinc-50 rounded-xl border border-zinc-200">
        No technique flaws detected yet. Play the video to log posture alerts by timestamp.
      </div>
    );
  }

  return (
    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
      {cues.map((c, i) => (
        <div
          key={`${c.id}-${c.timeSec}-${i}`}
          className={`flex items-center justify-between gap-2 p-2 rounded-lg text-xs border ${
            c.severity === "warn"
              ? "bg-amber-500/10 border-amber-500/20 text-amber-900"
              : "bg-indigo-50 border-indigo-200 text-indigo-900"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {c.severity === "warn" ? (
              <AlertTriangle className="size-3.5 text-amber-600 shrink-0" />
            ) : (
              <Info className="size-3.5 text-indigo-600 shrink-0" />
            )}
            <span className="truncate">{c.message}</span>
          </div>
          {onSeek && (
            <button
              onClick={() => onSeek(c.timeSec)}
              className="shrink-0 px-2 py-0.5 rounded bg-white/80 hover:bg-white text-[11px] font-mono border border-zinc-200 text-zinc-700 shadow-2xs hover:text-indigo-600"
              title={`Jump to ${formatTime(c.timeSec)}`}
            >
              {formatTime(c.timeSec)}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function PostureReportCard({
  videoName,
  durationSec,
  exerciseName,
  totalReps,
  meanFormScore,
  cleanFramesRatio,
  cues,
  onClose,
  onReplay,
}: {
  videoName: string;
  durationSec: number;
  exerciseName: string;
  totalReps: number;
  meanFormScore: number;
  cleanFramesRatio: number;
  cues: TimestampedCue[];
  onClose: () => void;
  onReplay: () => void;
}) {
  const isPass = meanFormScore >= 75;
  const isModerate = meanFormScore >= 50 && meanFormScore < 75;

  return (
    <div className="card-strong p-6 space-y-5 bg-white border-2 border-indigo-500/30 shadow-xl">
      <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4">
        <div>
          <span className={`text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-full ${
            isPass
              ? "bg-emerald-500/15 text-emerald-700 border border-emerald-500/20"
              : isModerate
                ? "bg-amber-500/15 text-amber-700 border border-amber-500/20"
                : "bg-rose-500/15 text-rose-700 border border-rose-500/20"
          }`}>
            {isPass ? "✓ Posture Passed (Expert Quality)" : isModerate ? "⚠ Moderate Form (Needs Improvement)" : "✕ Posture Issues Flagged"}
          </span>
          <h3 className="text-xl font-bold text-zinc-900 mt-2">Video Posture Assessment Report</h3>
          <p className="text-xs text-zinc-500">{videoName} · {Math.round(durationSec)}s duration</p>
        </div>
        <div className="text-right">
          <div className={`text-4xl font-extrabold tabular-nums ${
            isPass ? "text-emerald-600" : isModerate ? "text-amber-600" : "text-rose-600"
          }`}>
            {meanFormScore}<span className="text-lg text-zinc-400 font-normal">/100</span>
          </div>
          <p className="text-[10px] uppercase font-semibold text-zinc-500">Average Form Score</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-3 bg-zinc-50/70">
          <p className="text-[10px] uppercase text-zinc-500 font-semibold">Detected Movement</p>
          <p className="text-sm font-bold text-zinc-900 mt-0.5">{exerciseName}</p>
        </div>
        <div className="card p-3 bg-zinc-50/70">
          <p className="text-[10px] uppercase text-zinc-500 font-semibold">Reps Counted</p>
          <p className="text-sm font-bold text-indigo-600 tabular-nums mt-0.5">{totalReps} reps</p>
        </div>
        <div className="card p-3 bg-zinc-50/70">
          <p className="text-[10px] uppercase text-zinc-500 font-semibold">Clean Frames</p>
          <p className="text-sm font-bold text-emerald-600 tabular-nums mt-0.5">{Math.round(cleanFramesRatio * 100)}%</p>
        </div>
        <div className="card p-3 bg-zinc-50/70">
          <p className="text-[10px] uppercase text-zinc-500 font-semibold">Flagged Events</p>
          <p className="text-sm font-bold text-amber-600 tabular-nums mt-0.5">{cues.length} alerts</p>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-xs uppercase font-semibold tracking-wider text-zinc-600">
          Clinical Feedback & Corrective Notes
        </h4>
        {cues.length === 0 ? (
          <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3 border border-emerald-200">
            🌟 Great execution! No biomechanical threshold breaches were detected during this recording.
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs text-zinc-700">
            {Array.from(new Set(cues.map((c) => c.message))).map((msg, i) => (
              <li key={i} className="flex items-start gap-2 bg-amber-50/70 border border-amber-200/60 rounded-lg p-2 text-amber-900">
                <AlertTriangle className="size-3.5 text-amber-600 mt-0.5 shrink-0" />
                <span>{msg}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          onClick={onReplay}
          className="px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 rounded-xl border border-zinc-200"
        >
          Replay & Re-analyze
        </button>
        <button
          onClick={onClose}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-xs"
        >
          Done & Close Report
        </button>
      </div>
    </div>
  );
}
