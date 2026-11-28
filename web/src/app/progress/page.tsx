"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, Cell,
} from "recharts";
import { Trash2, LineChart as LineIcon, Dumbbell, Timer } from "lucide-react";
import { loadSessions, deleteSession, type SessionRecord } from "@/lib/session/store";
import { EXERCISE_BY_ID } from "@/lib/pose/exercises";

const pretty = (id: string) => EXERCISE_BY_ID[id]?.name ?? id.replace(/_/g, " ");

export default function ProgressPage() {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  useEffect(() => setSessions(loadSessions()), []);

  const trend = useMemo(
    () =>
      sessions.map((s) => ({
        date: new Date(s.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        form: s.meanFormScore,
        reps: s.reps.reduce((a, r) => a + r.count, 0),
      })),
    [sessions],
  );

  const perExercise = useMemo(() => {
    const m = new Map<string, number>();
    sessions.forEach((s) => s.reps.forEach((r) => m.set(r.exercise, (m.get(r.exercise) ?? 0) + r.count)));
    return Array.from(m.entries())
      .map(([exercise, reps]) => ({ exercise: pretty(exercise), reps }))
      .sort((a, b) => b.reps - a.reps);
  }, [sessions]);

  const totalReps = perExercise.reduce((a, x) => a + x.reps, 0);
  const totalMin = Math.round(sessions.reduce((a, s) => a + s.durationSec, 0) / 60);
  const colors = ["#34d399", "#22d3ee", "#a78bfa", "#fbbf24", "#f87171", "#60a5fa", "#f472b6", "#4ade80"];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Progress</h1>
        <p className="text-sm text-zinc-700">
          Session history stored locally in your browser. Form score is the
          autoencoder&apos;s assessment of how closely your kinematics match the
          expert cohort.
        </p>
      </div>

      {sessions.length === 0 ? (
        <div className="card p-12 text-center space-y-3">
          <Dumbbell className="size-10 mx-auto text-zinc-600" />
          <p className="text-zinc-600">No sessions yet — complete a live session to see your progress here.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              { icon: LineIcon, label: "Sessions", value: sessions.length },
              { icon: Dumbbell, label: "Total reps", value: totalReps },
              { icon: Timer, label: "Minutes", value: totalMin },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="card p-4 flex items-center gap-3">
                <Icon className="size-4 text-emerald-700" />
                <div>
                  <div className="text-xl font-semibold tabular-nums">{value}</div>
                  <div className="text-[11px] text-zinc-600">{label}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="card p-4">
              <h2 className="text-sm font-medium text-zinc-800 mb-3">Form score trend</h2>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={trend}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: "#64748b", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "#0b1120", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12 }} />
                  <Line type="monotone" dataKey="form" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="card p-4">
              <h2 className="text-sm font-medium text-zinc-800 mb-3">Reps per exercise</h2>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={perExercise} layout="vertical">
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#64748b", fontSize: 11 }} />
                  <YAxis type="category" dataKey="exercise" width={140} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: "#0b1120", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12 }} />
                  <Bar dataKey="reps" radius={[0, 6, 6, 0]}>
                    {perExercise.map((_, i) => (
                      <Cell key={i} fill={colors[i % colors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-zinc-600 border-b border-zinc-200">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Duration</th>
                  <th className="px-4 py-2.5">Exercises</th>
                  <th className="px-4 py-2.5">Reps</th>
                  <th className="px-4 py-2.5">Form</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {sessions.slice().reverse().map((s) => (
                  <tr key={s.id} className="border-b border-zinc-200 text-zinc-700">
                    <td className="px-4 py-2.5">
                      <div>
                        {new Date(s.date).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className={`text-[10px] uppercase font-semibold px-1.5 py-0.2 rounded ${
                          s.mode === "video"
                            ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                            : "bg-zinc-100 text-zinc-600 border border-zinc-200"
                        }`}>
                          {s.mode === "video" ? `📁 ${s.sourceName ?? "Video File"}` : "📹 Live Camera"}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{Math.floor(s.durationSec / 60)}m {s.durationSec % 60}s</td>
                    <td className="px-4 py-2.5 text-xs">
                      {s.reps.map((r) => pretty(r.exercise)).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums font-semibold">{s.reps.reduce((a, r) => a + r.count, 0)}</td>
                    <td className="px-4 py-2.5">
                      <span className={`tabular-nums font-bold ${s.meanFormScore >= 75 ? "text-emerald-700" : s.meanFormScore >= 50 ? "text-amber-700" : "text-rose-600"}`}>
                        {s.meanFormScore}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() => { deleteSession(s.id); setSessions(loadSessions()); }}
                        className="text-zinc-600 hover:text-red-500 cursor-pointer"
                        aria-label="delete session"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
