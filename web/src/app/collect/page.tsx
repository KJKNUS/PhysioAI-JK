"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CircleStop, Download, Database, Info } from "lucide-react";
import { PoseCamera } from "@/lib/pose/pose-camera";
import { mediapipeToCanonical } from "@/lib/pose/sources";
import { computeFeatures } from "@/lib/pose/features";
import { DATASET_EXERCISES } from "@/lib/pose/exercises";

/**
 * Data collection mode: record canonical landmarks + features per frame with
 * a chosen exercise label. Exports JSON in the training pipeline's format so
 * recordings can be merged into the dataset and models retrained - this is
 * how the team builds its own MediaPipe-domain dataset on top of KIMORE.
 */
export default function CollectPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poseRef = useRef<PoseCamera | null>(null);
  const rafRef = useRef(0);
  const recordingRef = useRef(false);
  const framesRef = useRef<Array<Record<string, unknown>>>([]);

  const [running, setRunning] = useState(false);
  const [recording, setRecording] = useState(false);
  const [label, setLabel] = useState(DATASET_EXERCISES[0].id);
  const [quality, setQuality] = useState("good");
  const [count, setCount] = useState(0);
  const [msg, setMsg] = useState("");
  const [status, setStatus] = useState("");

  const labelRef = useRef(label);
  const qualityRef = useRef(quality);
  useEffect(() => { labelRef.current = label; }, [label]);
  useEffect(() => { qualityRef.current = quality; }, [quality]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const video = videoRef.current;
    (video?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    if (video) video.srcObject = null;
    poseRef.current?.close();
    poseRef.current = null;
    setRunning(false);
    setRecording(false);
    recordingRef.current = false;
  }, []);

  const start = useCallback(async () => {
    try {
      setStatus("starting camera…");
      const video = videoRef.current!;
      poseRef.current = new PoseCamera();
      await poseRef.current.init(video, "lite");
      setStatus("");
      setRunning(true);
      const loop = () => {
        const pose = poseRef.current?.detect(video, performance.now());
        if (pose) {
          poseRef.current?.draw(canvasRef.current!, pose, { mirror: true, accent: "#a78bfa" });
          if (recordingRef.current) {
            const canonical = Array.from(mediapipeToCanonical(pose.world));
            const feats = Array.from(computeFeatures(mediapipeToCanonical(pose.world)));
            framesRef.current.push({
              label: labelRef.current,
              quality: qualityRef.current,
              tMs: Math.round(performance.now()),
              canonical_joints: canonical.map((v) => Number(v.toFixed(6))),
              features: feats.map((v) => Number(v.toFixed(6))),
            });
            setCount(framesRef.current.length);
          }
        }
        if (poseRef.current) rafRef.current = requestAnimationFrame(loop);
      };
      loop();
    } catch (e) {
      setStatus(`failed: ${String(e)}`);
    }
  }, []);

  useEffect(() => () => stop(), [stop]);

  const download = () => {
    if (!framesRef.current.length) return;
    const blob = new Blob([JSON.stringify({
      format: "physioai-collect-v1",
      spec: "shared/features-spec.json",
      source: "mediapipe-pose-landmarker",
      n_frames: framesRef.current.length,
      frames: framesRef.current,
    }, null, 1)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `physioai-${label}-${quality}-${new Date().toISOString().slice(0, 19).replaceAll(":", "")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg(`downloaded ${framesRef.current.length} frames - drop the file into training/data/collected/ and re-run the pipeline`);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Collect Data</h1>
        <p className="text-sm text-zinc-700">
          Record labeled landmark frames from your own webcam to extend the
          training set with MediaPipe-domain data. Files export in the exact
          format the training pipeline expects.
        </p>
      </div>

      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
        <div className="card-strong overflow-hidden">
          <div className="relative aspect-[4/3] bg-black/50">
            <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" style={{ transform: "scaleX(-1)" }} playsInline muted />
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" width={960} height={720} />
            {!running && (
              <div className="absolute inset-0 grid place-items-center bg-zinc-950/60 backdrop-blur-sm text-center px-6">
                <div className="space-y-3">
                  <Camera className="size-10 mx-auto text-zinc-300" />
                  <p className="text-sm text-zinc-100">{status || "Start the camera, pick a label, then record."}</p>
                </div>
              </div>
            )}
            {recording && (
              <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs">
                <span className="live-dot size-2 rounded-full bg-red-500" />
                <span className="tabular-nums text-zinc-100">{count} frames</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 p-3 text-xs">
            {running ? (
              <button onClick={stop} className="rounded-lg bg-red-500/90 hover:bg-red-500 px-3 py-1.5 text-white flex items-center gap-1.5">
                <CircleStop className="size-3.5" /> Stop camera
              </button>
            ) : (
              <button onClick={() => void start()} className="rounded-lg bg-gradient-to-r from-emerald-400 to-cyan-500 px-3 py-1.5 font-semibold text-white flex items-center gap-1.5">
                <Camera className="size-3.5" /> Start camera
              </button>
            )}
            <button
              onClick={() => { recordingRef.current = !recordingRef.current; setRecording(recordingRef.current); }}
              disabled={!running}
              className={`rounded-lg px-3 py-1.5 border disabled:opacity-40 ${recording ? "border-red-400/40 text-red-300 bg-red-400/10" : "border-zinc-200 text-zinc-700"}`}
            >
              {recording ? "Pause recording" : "Record frames"}
            </button>
            <button onClick={download} disabled={!count} className="rounded-lg border border-zinc-200 px-3 py-1.5 text-zinc-700 disabled:opacity-40 flex items-center gap-1.5">
              <Download className="size-3.5" /> Export JSON
            </button>
            <button
              onClick={() => { framesRef.current = []; setCount(0); setMsg(""); }}
              disabled={!count}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-zinc-700 disabled:opacity-40"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-4 space-y-3">
            <label className="block text-xs uppercase tracking-wider text-zinc-600">Exercise label</label>
            <select
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full rounded-lg bg-zinc-100 border border-zinc-200 px-3 py-2 text-sm text-zinc-800"
            >
              {DATASET_EXERCISES.map((e) => (
                <option key={e.id} value={e.id} className="bg-[#0b1120]">{e.name}</option>
              ))}
            </select>
            <label className="block text-xs uppercase tracking-wider text-zinc-600">Execution quality</label>
            <div className="flex gap-2">
              {["good", "poor"].map((q) => (
                <button
                  key={q}
                  onClick={() => setQuality(q)}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm border ${
                    quality === q
                      ? q === "good"
                        ? "border-emerald-400/40 text-emerald-700 bg-emerald-400/10"
                        : "border-amber-400/40 text-amber-700 bg-amber-400/10"
                      : "border-zinc-200 text-zinc-600"
                  }`}
                >
                  {q === "good" ? "Correct form" : "Deliberate errors"}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-zinc-600">
              For &quot;deliberate errors&quot;, exaggerate typical mistakes (trunk sway,
              half range, loss of balance) so models can learn to detect them.
            </p>
          </div>

          <div className="card p-4 space-y-2 text-sm text-zinc-700">
            <p className="flex items-center gap-2 text-zinc-800 font-medium">
              <Database className="size-4 text-emerald-700" /> Why collect?
            </p>
            <p className="text-xs leading-relaxed">
              The released models are trained on KIMORE (Kinect v2 skeletons).
              Recordings from this page capture MediaPipe landmarks of the same
              17 canonical joints, letting you fine-tune or retrain all models
              on your own cohort — closing the domain gap and demonstrating the
              full ML lifecycle.
            </p>
            <p className="flex items-start gap-2 text-[11px] text-zinc-600">
              <Info className="size-3.5 mt-0.5 shrink-0" />
              {msg || "Frames record at camera framerate with auto-orientation applied, identical to the live pipeline."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
