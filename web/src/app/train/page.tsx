"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Play, Square, Terminal, RefreshCw, CheckCircle2, XCircle,
  GraduationCap, LineChart as LineIcon, Timer, Zap, Laptop, Info, AlertTriangle,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";

/**
 * Live training console: streams the REAL Python pipeline over
 * /api/train (NDJSON over chunked HTTP). Everything on screen — logs,
 * learning curves, metrics — is parsed from the actual training output,
 * not simulated.
 */

const STEPS: Array<{ id: string; label: string; hint: string }> = [
  { id: "prepare", label: "Prepare dataset", hint: "parse 2,806 skeletons → 228k feature frames" },
  { id: "ensembles", label: "Train ensembles", hint: "SVM + RF + XGBoost, 2 tasks (~5 min)" },
  { id: "gru", label: "Train GRU", hint: "temporal deep model (~4 min)" },
  { id: "autoencoder", label: "Train autoencoder", hint: "unsupervised form model (~2 min)" },
  { id: "figures", label: "Figures + report", hint: "regenerate all evidence charts" },
];

type Status = "idle" | "running" | "done" | "error";

interface GruPoint { epoch: number; loss: number; acc: number }
interface AePoint { epoch: number; mse: number }

export default function TrainPage() {
  const [selected, setSelected] = useState<string[]>(["autoencoder"]);
  const [status, setStatus] = useState<Status>("idle");
  const [lines, setLines] = useState<string[]>([]);
  const [step, setStep] = useState("");
  const [gru, setGru] = useState<GruPoint[]>([]);
  const [ae, setAe] = useState<AePoint[]>([]);
  const [results, setResults] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [synced, setSynced] = useState<string | null>(null);
  const [isLocal, setIsLocal] = useState<boolean | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const bufWasRunning = useRef(false);

  useEffect(() => {
    fetch("/api/train?check=1")
      .then((r) => (r.ok ? r.json() : { available: false }))
      .then((data) => setIsLocal(Boolean(data.available)))
      .catch(() => setIsLocal(false));
  }, []);

  useEffect(() => {
    if (status !== "running") return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [status, startedAt]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines]);

  const toggle = (id: string) => {
    if (status === "running") return;
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const start = async () => {
    if (!selected.length) return;
    setStatus("running");
    bufWasRunning.current = true;
    setLines([]);
    setGru([]);
    setAe([]);
    setResults([]);
    setSynced(null);
    setStartedAt(Date.now());
    setElapsed(0);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch(`/api/train?steps=${selected.join(",")}`, { signal: ctrl.signal });
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n");
        buf = parts.pop() ?? "";
        for (const part of parts) {
          if (!part.trim()) continue;
          const ev = JSON.parse(part) as { type: string; line?: string; name?: string; message?: string };
          if (ev.type === "step" && ev.name) {
            const label = STEPS.find((s) => s.id === ev.name)?.label ?? ev.name;
            setStep(label);
            setLines((l) => [...l.slice(-800), `── ${label} ──`]);
          } else if (ev.type === "log" && ev.line) {
            const line = ev.line;
            setLines((l) => [...l.slice(-800), line]);
            // live learning curves from the real epoch output
            let m = line.match(/^epoch (\d+): train_loss=([\d.]+) val_acc=([\d.]+)/);
            if (m) {
              const [, e, loss, acc] = m;
              setGru((g) => [...g, { epoch: +e, loss: +loss, acc: +acc }]);
            }
            m = line.match(/^epoch (\d+): train=([\d.]+) val=([\d.]+)/);
            if (m) {
              const [, e, , val] = m;
              setAe((a) => [...a, { epoch: +e, mse: +val }]);
            }
            if (/acc=|AUC|macroF1|threshold\(p99/.test(line)) setResults((r) => [...r.slice(-12), line]);
          } else if (ev.type === "done") {
            bufWasRunning.current = false;
            setStatus("done");
          } else if (ev.type === "error") {
            bufWasRunning.current = false;
            setLines((l) => [...l, `ERROR: ${ev.message}`]);
            setStatus("error");
          }
        }
      }
      if (bufWasRunning.current) setStatus("done");
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setLines((l) => [...l, `stream error: ${String(e)}`]);
        setStatus("error");
      } else {
        setStatus("idle");
      }
      bufWasRunning.current = false;
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    setStatus("idle");
  };

  const syncToApp = async () => {
    setSynced("syncing…");
    const r = await fetch("/api/sync", { method: "POST" });
    const j = (await r.json()) as { ok: boolean };
    setSynced(j.ok ? "models + figures synced — refresh the page to use them" : "sync failed (see server console)");
  };

  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <GraduationCap className="size-6 text-indigo-600" /> Live Training
            <span className="text-xs uppercase font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
              Local Mode Only
            </span>
          </h1>
          <p className="text-sm text-zinc-600">
            Executes the real Python ML/DL training pipeline on this machine and streams output live.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {status === "running" ? (
            <button onClick={stop} className="flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 px-4 py-2 text-sm font-medium text-white">
              <Square className="size-4" /> Stop
            </button>
          ) : (
            <button
              onClick={() => void start()}
              disabled={!selected.length || isLocal === false}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play className="size-4" /> {isLocal === false ? "Local Mode Only" : `Train ${selected.length > 0 ? `(${selected.length} step${selected.length > 1 ? "s" : ""})` : ""}`}
            </button>
          )}
        </div>
      </div>

      {/* Online / Hosted Mode Notice */}
      {isLocal === false && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-zinc-800 dark:text-zinc-200">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0">
              <Laptop className="size-5" />
            </div>
            <div className="space-y-2 flex-1">
              <h3 className="font-semibold text-base text-amber-900 dark:text-amber-300">
                Model Training Requires Local Environment
              </h3>
              <p className="text-zinc-600 text-xs sm:text-sm">
                Training spawns Python 3.12 (PyTorch, scikit-learn, XGBoost) and parses the KIMORE raw dataset. On hosted cloud deployments (like Vercel), model training is disabled because serverless platforms do not run Python training environments.
              </p>
              <p className="text-xs text-zinc-500">
                ✨ <strong>Note:</strong> Real-time on-device inference, pose tracking, and form feedback work seamlessly everywhere across the rest of the web app (Live Session, Library, Diagnostics).
              </p>
              <div className="pt-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">To run model training locally:</p>
                <div className="bg-zinc-900 text-zinc-100 rounded-xl p-3 font-mono text-xs overflow-x-auto space-y-1">
                  <p className="text-zinc-400"># 1. Setup Python virtual environment & install requirements</p>
                  <p className="text-emerald-400">python3.12 -m venv .venv && .venv/bin/pip install -r training/requirements.txt</p>
                  <p className="text-zinc-400 pt-1"># 2. Run local Next.js dev server</p>
                  <p className="text-emerald-400">cd web && npm install && npm run dev</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* status strip */}
      <div className="card px-4 py-3 flex items-center gap-4 flex-wrap text-sm">
        <span className={`flex items-center gap-1.5 font-medium ${
          status === "running" ? "text-indigo-600" : status === "done" ? "text-emerald-700" : status === "error" ? "text-red-600" : "text-zinc-600"
        }`}>
          {status === "running" && <Zap className="size-4 live-dot" />}
          {status === "done" && <CheckCircle2 className="size-4" />}
          {status === "error" && <XCircle className="size-4" />}
          {status === "running" ? `training — ${step}` : status === "done" ? "completed" : status === "error" ? "failed" : isLocal === false ? "online mode (training offline)" : "ready (local mode)"}
        </span>
        <span className="flex items-center gap-1 text-zinc-500"><Timer className="size-3.5" />{mmss}</span>
        <span className="flex items-center gap-1 text-zinc-500"><Terminal className="size-3.5" />{lines.length} log lines</span>
        {isLocal && (
          <span className="text-zinc-500 hidden sm:inline">logs → <code className="font-mono text-indigo-600">training/reports/training_log.txt</code></span>
        )}
        {status === "done" && (
          <button onClick={() => void syncToApp()} className="ml-auto flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100">
            <RefreshCw className="size-3.5" /> Apply to app (sync models)
          </button>
        )}
        {synced && <span className="text-xs text-emerald-700">{synced}</span>}
      </div>

      <div className="grid lg:grid-cols-[1fr_1fr] gap-4">
        {/* step picker + live curves */}
        <div className="space-y-4">
          <div className="card p-4">
            <p className="text-xs uppercase tracking-wider text-zinc-500 mb-3">Pipeline steps</p>
            <div className="space-y-2">
              {STEPS.map((s) => {
                const on = selected.includes(s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => toggle(s.id)}
                    disabled={status === "running"}
                    className={`w-full flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-60 ${
                      on ? "border-indigo-300 bg-indigo-50" : "border-zinc-200 bg-white hover:bg-zinc-50"
                    }`}
                  >
                    <span>
                      <span className={`block text-sm font-medium ${on ? "text-indigo-700" : "text-zinc-800"}`}>{s.label}</span>
                      <span className="block text-[11px] text-zinc-500">{s.hint}</span>
                    </span>
                    <span className={`size-4 rounded-full border-2 grid place-items-center ${
                      on ? "border-indigo-500 bg-indigo-500" : "border-zinc-300"
                    }`}>
                      {on && <CheckCircle2 className="size-3 text-white" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {(gru.length > 1 || ae.length > 1) && (
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wider text-zinc-500 mb-2 flex items-center gap-1.5">
                <LineIcon className="size-3.5" /> Live learning curves (real epochs)
              </p>
              {gru.length > 1 && (
                <div className="mb-3">
                  <p className="text-[11px] text-zinc-600 mb-1">GRU — training loss & validation accuracy</p>
                  <ResponsiveContainer width="100%" height={140}>
                    <LineChart data={gru}>
                      <CartesianGrid stroke="#e4e4e7" strokeDasharray="3 3" />
                      <XAxis dataKey="epoch" tick={{ fill: "#71717a", fontSize: 10 }} />
                      <YAxis yAxisId="l" tick={{ fill: "#71717a", fontSize: 10 }} />
                      <YAxis yAxisId="r" orientation="right" domain={[0, 1]} tick={{ fill: "#71717a", fontSize: 10 }} />
                      <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e4e4e7", borderRadius: 8 }} />
                      <Line yAxisId="l" dataKey="loss" stroke="#7c3aed" strokeWidth={2} dot={false} />
                      <Line yAxisId="r" dataKey="acc" stroke="#059669" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              {ae.length > 1 && (
                <div>
                  <p className="text-[11px] text-zinc-600 mb-1">Autoencoder — validation MSE</p>
                  <ResponsiveContainer width="100%" height={140}>
                    <LineChart data={ae}>
                      <CartesianGrid stroke="#e4e4e7" strokeDasharray="3 3" />
                      <XAxis dataKey="epoch" tick={{ fill: "#71717a", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#71717a", fontSize: 10 }} />
                      <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e4e4e7", borderRadius: 8 }} />
                      <Line dataKey="mse" stroke="#4f46e5" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {results.length > 0 && (
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wider text-zinc-500 mb-2">Metrics as they land</p>
              <div className="space-y-1.5 font-mono text-[11px]">
                {results.map((r, i) => (
                  <p key={i} className="text-zinc-800 bg-indigo-50 rounded px-2 py-1">{r}</p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* live terminal */}
        <div className="card-strong overflow-hidden flex flex-col h-[640px]">
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-zinc-200 bg-zinc-50">
            <Terminal className="size-4 text-zinc-600" />
            <span className="text-xs font-medium text-zinc-700">training console — verbatim output</span>
            {status === "running" && <span className="live-dot ml-auto size-2 rounded-full bg-red-500" />}
          </div>
          <div ref={logRef} className="flex-1 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed bg-zinc-950">
            {lines.length === 0 && (
              <p className="text-zinc-500 italic">
                $ select steps and press Train — the pipeline runs locally via .venv Python…
              </p>
            )}
            {lines.map((l, i) => (
              <p key={i} className={
                l.startsWith("──") ? "text-indigo-400 font-bold my-1"
                : l.startsWith("ERROR") ? "text-red-400"
                : /acc=|AUC|macroF1|threshold/.test(l) ? "text-emerald-400"
                : /epoch \d+/.test(l) ? "text-cyan-300"
                : /Warning|warn/.test(l) ? "text-zinc-600"
                : "text-zinc-300"
              }>
                {l}
              </p>
            ))}
          </div>
        </div>
      </div>

      <p className="text-xs text-zinc-600">
        <b>Live sessions are never interrupted</b> — the app runs its own copy of the models, and new ones take
        over only after you press <b>Apply to app</b> and refresh. Trained models land in{" "}
        <code className="font-mono text-indigo-600">training/models/</code> and the transcript in the evidence
        pack. <Link href="/about" className="text-indigo-600 hover:underline">See current benchmarks</Link>.
      </p>
    </div>
  );
}
