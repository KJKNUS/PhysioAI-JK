"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, ShieldCheck, Square, ScanLine, LoaderCircle } from "lucide-react";
import { PoseCamera } from "@/lib/pose/pose-camera";
import { mediapipeToCanonical } from "@/lib/pose/sources";
import { computeFeatures, featuresToDegrees } from "@/lib/pose/features";
import { FeedbackEngine } from "@/lib/pose/feedback";
import { DEMO_EXERCISE, DemoCounter, hasDemoTracking } from "@/lib/pose/proposal-demo";

type Status = "idle" | "loading" | "running" | "stopped" | "error";
type Reading = { left: number; right: number; reps: number; instruction: string; cue: string };
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50";

function cameraError(error: unknown, stage: string) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") return "Camera permission was denied. Allow camera access in your browser, then try again.";
    if (error.name === "NotFoundError") return "No camera was found. Connect a webcam, then try again.";
    if (error.name === "NotReadableError") return "The camera is unavailable. Close other applications using it, then try again.";
  }
  return stage === "model"
    ? "Pose tracking could not load. Check your connection and WebGL support, then try again."
    : "The camera could not start. Check your camera and browser permissions, then try again.";
}

export function ProposalDemo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<PoseCamera | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef(0);
  const generationRef = useRef(0);
  const busyRef = useRef(false);
  const counterRef = useRef(new DemoCounter());
  const feedbackRef = useRef(new FeedbackEngine(DEMO_EXERCISE));
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [reps, setReps] = useState(0);
  const [tracking, setTracking] = useState(false);

  const release = useCallback(() => {
    generationRef.current += 1;
    busyRef.current = false;
    cancelAnimationFrame(animationRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    cameraRef.current?.close();
    cameraRef.current = null;
    const video = videoRef.current;
    if (video) { video.pause(); video.srcObject = null; }
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    counterRef.current.interrupt();
  }, []);

  const stop = useCallback(() => {
    release();
    setStatus("stopped");
    setTracking(false);
    setReading(null);
    setMessage("Camera stopped. Start again when you are ready.");
  }, [release]);

  useEffect(() => {
    const onHidden = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", release);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", release);
      release();
    };
  }, [release, stop]);

  function reset() {
    counterRef.current.reset();
    feedbackRef.current = new FeedbackEngine(DEMO_EXERCISE);
    setReps(0);
    setReading(null);
    setTracking(false);
  }

  async function start() {
    if (busyRef.current || cameraRef.current) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setMessage("Camera access requires HTTPS or localhost in a supported browser.");
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    busyRef.current = true;
    const generation = ++generationRef.current;
    const camera = new PoseCamera();
    let stream: MediaStream | null = null;
    let stage = "model";
    setStatus("loading");
    setMessage("Loading pose tracking…");
    reset();
    try {
      await camera.initLandmarker("lite");
      if (generation !== generationRef.current) { camera.close(); return; }
      stage = "camera";
      setMessage("Allow camera access to begin.");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 960, height: 720, facingMode: "user" }, audio: false,
      });
      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        camera.close();
        return;
      }
      streamRef.current = stream;
      cameraRef.current = camera;
      video.srcObject = stream;
      await video.play();
      if (generation !== generationRef.current) return;
      stream.getVideoTracks().forEach((track) => track.addEventListener("ended", () => {
        if (generation === generationRef.current) stop();
      }, { once: true }));
      busyRef.current = false;
      setStatus("running");
      setMessage("Keep your head, arms and hips in view.");
      let lastSeen = 0;
      let lastPaint = 0;
      let lastFrame = -1;
      function tick(now: number) {
        if (generation !== generationRef.current) return;
        const canvas = canvasRef.current;
        if (!canvas || !video) return;
        if (video.readyState >= 2 && video.currentTime !== lastFrame) {
          lastFrame = video.currentTime;
          const pose = camera.detect(video, now);
          if (pose && hasDemoTracking(pose)) {
            lastSeen = now;
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
            }
            camera.draw(canvas, pose, { mirror: true, accent: "#818cf8" });
            const angles = featuresToDegrees(computeFeatures(mediapipeToCanonical(pose.world)));
            const result = counterRef.current.update(angles.shoulder_elev_l, angles.shoulder_elev_r, now);
            feedbackRef.current.update(angles, now);
            if (now - lastPaint >= 100) {
              lastPaint = now;
              setTracking(true);
              setReps(result.reps);
              setReading({
                left: Math.round(angles.shoulder_elev_l),
                right: Math.round(angles.shoulder_elev_r),
                ...result,
                cue: feedbackRef.current.activeCues[0]?.message ?? "Keep your movement slow and controlled.",
              });
            }
          }
        }
        if (now - lastSeen > 500) {
          camera.draw(canvas, null, { mirror: true, accent: "#818cf8" });
          counterRef.current.interrupt();
          feedbackRef.current = new FeedbackEngine(DEMO_EXERCISE);
          if (now - lastPaint >= 100) {
            lastPaint = now;
            setTracking(false);
            setReading(null);
          }
        }
        animationRef.current = requestAnimationFrame(tick);
      }
      animationRef.current = requestAnimationFrame(tick);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      camera.close();
      if (generation !== generationRef.current) return;
      release();
      setStatus("error");
      setTracking(false);
      setReading(null);
      setMessage(cameraError(error, stage));
    }
  }

  const active = status === "running";
  const loading = status === "loading";
  const statusText = loading ? "Starting…" : active ? tracking ? "Tracking movement" : "Waiting for pose" : status === "error" ? "Setup needed" : "Camera off";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Proposal demonstration</h1>
          <p className="mt-2 max-w-2xl text-zinc-600">A technical prototype for webcam movement tracking and immediate feedback.</p>
        </div>
        <p className="flex shrink-0 items-center gap-2 text-sm text-zinc-600"><ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" /> Camera processing stays on this device</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        <section className="card-strong overflow-hidden" aria-label="Camera demonstration">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <h2 className="font-semibold">Live movement</h2>
            <span role="status" className="flex items-center gap-2 text-sm text-zinc-600">
              <span className={`size-2 rounded-full ${active && tracking ? "bg-emerald-500" : loading || active ? "bg-amber-500" : "bg-zinc-400"}`} aria-hidden="true" />
              {statusText}
            </span>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden bg-zinc-950">
            <video ref={videoRef} autoPlay muted playsInline aria-label="Mirrored webcam preview" className="absolute inset-0 size-full -scale-x-100 object-contain" />
            <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-contain" />
            {!active && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center text-white">
                {loading ? <LoaderCircle className="size-10 motion-safe:animate-spin text-indigo-300" aria-hidden="true" /> : <Camera className="size-10 text-indigo-300" aria-hidden="true" />}
                <p className="text-xl font-medium">{loading ? "Preparing your camera" : "Ready when you are"}</p>
                <p className="max-w-sm text-sm leading-relaxed text-zinc-300">{loading ? message : "Stand back so your head, hips and raised hands fit inside the camera view."}</p>
              </div>
            )}
            {active && !tracking && <div className="absolute inset-x-4 bottom-4 rounded-lg bg-zinc-950/85 p-3 text-center text-sm text-white">Keep your head, shoulders, hands and hips visible. Counting waits for reliable tracking.</div>}
          </div>
          <div className="flex flex-wrap gap-3 px-5 py-4">
            {active || loading ? (
              <button type="button" onClick={stop} className={`${button} bg-zinc-900 text-white hover:bg-zinc-700`}><Square className="size-4" aria-hidden="true" />{loading ? "Cancel" : "Stop camera"}</button>
            ) : (
              <button type="button" onClick={start} className={`${button} bg-indigo-600 text-white hover:bg-indigo-700`}><Camera className="size-4" aria-hidden="true" />{status === "error" ? "Try camera again" : "Start camera"}</button>
            )}
            <button type="button" onClick={reset} disabled={loading} className={`${button} border border-zinc-200 text-zinc-700 hover:bg-zinc-50`}><RotateCcw className="size-4" aria-hidden="true" />Reset repetitions</button>
          </div>
          {status === "error" && <p role="alert" className="mx-5 mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}
          {status === "stopped" && <p role="status" className="px-5 pb-4 text-sm text-zinc-600">{message}</p>}
        </section>

        <aside className="space-y-5" aria-label="Exercise and feedback">
          <section className="card p-6">
            <p className="text-sm font-medium text-indigo-600">Selected exercise</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">Double arm elevation</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">Start with arms at your sides. Raise both arms overhead, then lower them slowly to complete one repetition.</p>
            <div className="mt-5 border-t border-zinc-100 pt-5">
              <p className="text-sm text-zinc-600">Completed repetitions</p>
              <p className="mt-1 text-7xl font-semibold tabular-nums tracking-tight text-indigo-600" aria-live="polite" aria-atomic="true">{reps}</p>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-zinc-100 pt-4">
              <div><dt className="text-sm text-zinc-600">Left shoulder</dt><dd className="mt-1 text-2xl font-medium tabular-nums">{reading ? `${reading.left}°` : "—"}</dd></div>
              <div><dt className="text-sm text-zinc-600">Right shoulder</dt><dd className="mt-1 text-2xl font-medium tabular-nums">{reading ? `${reading.right}°` : "—"}</dd></div>
            </dl>
          </section>
          <section className="rounded-xl border border-indigo-100 bg-indigo-50 p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-indigo-700"><ScanLine className="size-4" aria-hidden="true" />Movement guidance</h2>
            <p className="mt-3 text-xl font-medium leading-snug">{reading?.instruction ?? (active ? "Move into the camera view" : "Start the camera to begin")}</p>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">{reading?.cue ?? "Keep both arms visible and your trunk upright."}</p>
          </section>
          <p className="px-1 text-xs leading-relaxed text-zinc-500">This focused demo uses pose landmarks and joint-angle rules. It does not display an AI diagnosis or a clinically validated form score. No session recording is saved.</p>
        </aside>
      </div>
    </div>
  );
}
