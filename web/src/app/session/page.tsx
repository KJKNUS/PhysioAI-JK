"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera, CircleStop, Volume2, VolumeX, Sparkles, RotateCcw,
  Cpu, Save, ChevronRight, Upload, Play, Pause, FileVideo,
  Film, RotateCw, FileText,
} from "lucide-react";
import { PoseCamera } from "@/lib/pose/pose-camera";
import { mediapipeToCanonical } from "@/lib/pose/sources";
import { computeFeatures, featuresToDegrees } from "@/lib/pose/features";
import { InferenceEngine } from "@/lib/inference/engine";
import { RepCounter } from "@/lib/pose/repcounter";
import { FeedbackEngine, type Cue } from "@/lib/pose/feedback";
import { EXERCISES, EXERCISE_BY_ID, RAW_LABEL_TO_EXERCISE_ID } from "@/lib/pose/exercises";
import {
  Gauge, ProbBars, CueList, StatPill,
  PostureVerdictBanner, TimestampedCueLog, PostureReportCard,
  type TimestampedCue,
} from "@/components/session-ui";
import { saveSession } from "@/lib/session/store";

const toExerciseId = (rawLabel: string) => RAW_LABEL_TO_EXERCISE_ID[rawLabel] ?? rawLabel;

const prettyName = (id: string) =>
  (EXERCISE_BY_ID[id]?.name ?? id.replace(/_/g, " "));

function beep(kind: "rep" | "warn") {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain).connect(ctx.destination);
    osc.frequency.value = kind === "rep" ? 880 : 320;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
    osc.onended = () => ctx.close();
  } catch { /* audio unavailable */ }
}

function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch { /* tts unavailable */ }
}

type SourceTab = "webcam" | "upload";
type Status = "idle" | "loading" | "running" | "paused";

export default function SessionPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const poseRef = useRef<PoseCamera | null>(null);
  const engineRef = useRef<InferenceEngine | null>(null);
  const repRef = useRef<RepCounter | null>(null);
  const feedbackRef = useRef<FeedbackEngine | null>(null);
  const rafRef = useRef(0);
  const inFlight = useRef(false);
  const startedAt = useRef(0);
  const isPlayingRef = useRef(false);

  const statsRef = useRef({
    frames: 0,
    formSum: 0,
    formN: 0,
    cleanFramesN: 0,
    repsByEx: new Map<string, { count: number; formSum: number; formN: number }>(),
  });

  const [sourceTab, setSourceTab] = useState<SourceTab>("webcam");
  const [status, setStatus] = useState<Status>("idle");
  const [progressMsg, setProgressMsg] = useState("");
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [selected, setSelected] = useState<string>("double_arm_elevation_center");
  const [audio, setAudio] = useState(true);
  const [quality, setQuality] = useState<"lite" | "full">("lite");
  const [mirror, setMirror] = useState(true); // default true for webcam, false for upload

  // Live inferences
  const [exerciseLabel, setExerciseLabel] = useState("awaiting pose…");
  const [currentExerciseId, setCurrentExerciseId] = useState("double_arm_elevation_center");
  const [probs, setProbs] = useState<number[]>([]);
  const [gruProbs, setGruProbs] = useState<number[] | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [reps, setReps] = useState(0);
  const [form, setForm] = useState(100);
  const [expertProb, setExpertProb] = useState(1);
  const [cues, setCues] = useState<Cue[]>([]);
  const [timestampedCues, setTimestampedCues] = useState<TimestampedCue[]>([]);
  const [fps, setFps] = useState(0);
  const [latency, setLatency] = useState(0);
  const [signal, setSignal] = useState<{ v: number; up: number; down: number } | null>(null);
  const [saved, setSaved] = useState(false);

  // Video Upload States
  const [videoFile, setVideoFile] = useState<{ name: string; size: string; duration: number } | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showReport, setShowReport] = useState(false);
  const [reportData, setReportData] = useState<{
    videoName: string;
    durationSec: number;
    exerciseName: string;
    totalReps: number;
    meanFormScore: number;
    cleanFramesRatio: number;
    cues: TimestampedCue[];
  } | null>(null);

  const selectedRef = useRef(selected);
  const modeRef = useRef(mode);
  const audioRef = useRef(audio);
  const probsRef = useRef<number[]>([]);
  const confidenceRef = useRef(confidence);
  const lastFormRef = useRef(100);
  const repRefLabel = useRef("");
  const mirrorRef = useRef(mirror);
  const sourceTabRef = useRef(sourceTab);

  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { audioRef.current = audio; }, [audio]);
  useEffect(() => { confidenceRef.current = confidence; }, [confidence]);
  useEffect(() => { mirrorRef.current = mirror; }, [mirror]);
  useEffect(() => { sourceTabRef.current = sourceTab; }, [sourceTab]);

  // Check URL query param on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("mode") === "upload") {
        setSourceTab("upload");
        setMirror(false);
      }
    }
  }, []);

  const argmax = (a: number[]) => a.reduce((bi, v, i, arr) => (v > arr[bi] ? i : bi), 0);
  const activeAutoLabel = () => {
    const p = probsRef.current;
    const classes = engineRef.current?.exerciseMeta.classes ?? [];
    if (!p.length) return undefined;
    return classes[argmax(p)];
  };

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const resetMetrics = useCallback(() => {
    setReps(0);
    setForm(100);
    setExpertProb(1);
    setConfidence(0);
    setProbs([]);
    setGruProbs(null);
    setCues([]);
    setTimestampedCues([]);
    setSignal(null);
    repRef.current?.reset();
    engineRef.current?.reset();
    statsRef.current = {
      frames: 0,
      formSum: 0,
      formN: 0,
      cleanFramesN: 0,
      repsByEx: new Map(),
    };
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    isPlayingRef.current = false;
    const video = videoRef.current;
    if (video) {
      video.pause();
      const stream = video.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      if (sourceTabRef.current === "webcam") {
        video.srcObject = null;
      }
    }
    poseRef.current?.close();
    poseRef.current = null;

    // persist session if enough frames recorded
    const dur = (performance.now() - startedAt.current) / 1000;
    const s = statsRef.current;
    if (s.frames > 30) {
      const repsArr = Array.from(s.repsByEx.entries()).map(([exercise, v]) => ({
        exercise,
        count: v.count,
        meanFormScore: Math.round(v.formSum / Math.max(1, v.formN)),
      }));
      const meanScore = Math.round(s.formSum / Math.max(1, s.formN));
      saveSession({
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        durationSec: Math.round(dur),
        reps: repsArr,
        meanFormScore: meanScore,
        frames: s.frames,
        mode: sourceTabRef.current === "upload" ? "video" : modeRef.current,
        sourceName: sourceTabRef.current === "upload" ? videoFile?.name : "Live Webcam",
        verdict: meanScore >= 75 ? "expert" : meanScore >= 50 ? "moderate" : "poor",
      });
      setSaved(true);
    }
    setStatus("idle");
  }, [videoFile]);

  // Frame processing loop used by both Webcam and Video Playback
  const processCurrentFrame = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || video.readyState < 2 || !poseRef.current) return;

    // Align canvas resolution with video intrinsic dimensions
    if (canvas && video.videoWidth && video.videoHeight) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
    }

    const now = performance.now();
    const pose = poseRef.current.detect(video, now);
    if (pose) {
      const canonical = mediapipeToCanonical(pose.world);
      const feats = computeFeatures(canonical);
      const angles = featuresToDegrees(feats);

      // Rep counting + Feedback rules
      const ex = modeRef.current === "manual"
        ? EXERCISE_BY_ID[selectedRef.current]
        : EXERCISE_BY_ID[toExerciseId(activeAutoLabel() ?? "")] ?? EXERCISES[0];

      if (!repRef.current || repRefLabel.current !== ex.id) {
        repRef.current = new RepCounter(ex);
        repRefLabel.current = ex.id;
        feedbackRef.current = new FeedbackEngine(ex);
      }

      const sigVal = angles[ex.repSignal] ?? 0;
      const { counted } = repRef.current.update(sigVal, now);
      if (counted) {
        const s = statsRef.current;
        const bucket = s.repsByEx.get(ex.id) ?? { count: 0, formSum: 0, formN: 0 };
        bucket.count += 1;
        bucket.formSum += lastFormRef.current;
        bucket.formN += 1;
        s.repsByEx.set(ex.id, bucket);
        setReps(repRef.current.reps);
        if (audioRef.current) beep("rep");
      }
      const th = repRef.current.thresholds;
      setSignal({ v: sigVal, up: th.up, down: th.down });

      const fired = feedbackRef.current!.update(angles, now) ?? [];
      if (fired.length) {
        setCues([...feedbackRef.current!.activeCues]);
        const curSec = Math.round(video.currentTime);
        setTimestampedCues((prev) => {
          const newEntries: TimestampedCue[] = fired.map((f) => ({
            id: f.id,
            message: f.message,
            severity: f.severity,
            timeSec: curSec,
          }));
          const combined = [...prev, ...newEntries];
          return combined.filter((v, i, a) => a.findIndex((t) => t.id === v.id && Math.abs(t.timeSec - v.timeSec) < 2) === i);
        });

        if (audioRef.current) {
          beep("warn");
          speak(fired.find((f) => f.severity === "warn")?.message ?? fired[0].message);
        }
      }

      // ONNX model inference
      if (!inFlight.current && engineRef.current?.ready) {
        inFlight.current = true;
        try {
          const r = await engineRef.current.processFrame(feats);
          probsRef.current = r.exerciseProbs;
          setProbs(r.exerciseProbs);
          setGruProbs(r.gruProbs);
          setConfidence(r.exerciseConfidence);
          setExpertProb(r.expertProb);
          setLatency(r.latencyMs);

          if (modeRef.current === "auto") {
            const exId = toExerciseId(r.exerciseTop);
            setExerciseLabel(prettyName(exId));
            setCurrentExerciseId(exId);
          }

          lastFormRef.current = r.formScore;
          setForm(r.formScore);

          const s = statsRef.current;
          s.frames++;
          s.formSum += r.formScore;
          s.formN++;
          if (r.formScore >= 70) s.cleanFramesN++;
        } finally {
          inFlight.current = false;
        }
      }

      const accent = lastFormRef.current >= 75 ? "#34d399" : lastFormRef.current >= 50 ? "#fbbf24" : "#f87171";
      if (canvas) {
        poseRef.current.draw(canvas, pose, { mirror: mirrorRef.current, accent });
      }
    }
  }, []);

  // Main animation loop
  const startAnimationLoop = useCallback(() => {
    let lastFpsT = performance.now();
    let frameCount = 0;

    const loop = async () => {
      if (!isPlayingRef.current) return;
      const video = videoRef.current;
      if (video) {
        setCurrentTime(video.currentTime);
        frameCount++;
        const now = performance.now();
        if (now - lastFpsT > 1000) {
          setFps(Math.round((frameCount * 1000) / (now - lastFpsT)));
          frameCount = 0;
          lastFpsT = now;
        }
        await processCurrentFrame();
      }
      if (isPlayingRef.current) {
        rafRef.current = requestAnimationFrame(() => void loop());
      }
    };
    rafRef.current = requestAnimationFrame(() => void loop());
  }, [processCurrentFrame]);

  // Start Webcam Session
  const startWebcam = useCallback(async () => {
    setSaved(false);
    setShowReport(false);
    setStatus("loading");
    try {
      if (!engineRef.current) {
        engineRef.current = new InferenceEngine();
        await engineRef.current.init(setProgressMsg);
      }
      setProgressMsg("requesting camera");
      const video = videoRef.current!;
      poseRef.current = new PoseCamera();
      await poseRef.current.startWebcam(video, quality);
      engineRef.current.reset();
      resetMetrics();
      startedAt.current = performance.now();
      isPlayingRef.current = true;
      setStatus("running");
      startAnimationLoop();
    } catch (err) {
      console.error(err);
      setProgressMsg(
        err instanceof Error && err.name === "NotAllowedError"
          ? "camera permission denied — allow camera access and retry"
          : `failed to start: ${String(err)}`,
      );
      setStatus("idle");
    }
  }, [quality, resetMetrics, startAnimationLoop]);

  // Load an uploaded Video File (or sample)
  const handleLoadVideo = useCallback(async (source: File | string, filename?: string) => {
    cancelAnimationFrame(rafRef.current);
    isPlayingRef.current = false;
    const video = videoRef.current;
    if (video) {
      video.pause();
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSaved(false);
    setShowReport(false);
    setStatus("loading");
    setProgressMsg("loading video & AI models");

    try {
      if (!engineRef.current) {
        engineRef.current = new InferenceEngine();
        await engineRef.current.init(setProgressMsg);
      }

      const video = videoRef.current!;
      if (!poseRef.current) {
        poseRef.current = new PoseCamera();
      }
      await poseRef.current.loadVideo(video, source, quality);

      const name = typeof source === "string" ? (filename ?? "Sample Video") : source.name;
      const sizeStr = typeof source === "string" ? "2.4 MB" : `${(source.size / (1024 * 1024)).toFixed(1)} MB`;
      const dur = video.duration || 0;

      setVideoFile({ name, size: sizeStr, duration: dur });
      setDuration(dur);
      setCurrentTime(0);
      setMirror(false); // uploaded video default unmirrored
      resetMetrics();
      setStatus("idle");
      setProgressMsg("");
    } catch (err) {
      console.error(err);
      setProgressMsg(`Failed to load video: ${String(err)}`);
      setStatus("idle");
    }
  }, [quality, resetMetrics]);

  // Play / Pause Video File
  const togglePlayVideo = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      setShowReport(false);
      try {
        if (!poseRef.current) {
          poseRef.current = new PoseCamera();
          await poseRef.current.initLandmarker(quality);
        }
        if (!engineRef.current) {
          engineRef.current = new InferenceEngine();
          await engineRef.current.init();
        }
        await video.play();
        isPlayingRef.current = true;
        setStatus("running");
        if (startedAt.current === 0) startedAt.current = performance.now();
        startAnimationLoop();
      } catch (e) {
        console.error(e);
      }
    } else {
      video.pause();
      isPlayingRef.current = false;
      setStatus("paused");
      cancelAnimationFrame(rafRef.current);
    }
  }, [quality, startAnimationLoop]);

  // Seek video
  const handleSeek = (sec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(sec, video.duration || 0));
    setCurrentTime(video.currentTime);
    void processCurrentFrame();
  };

  // Video playback completion handler
  const handleVideoEnded = useCallback(() => {
    isPlayingRef.current = false;
    setStatus("idle");
    cancelAnimationFrame(rafRef.current);

    const s = statsRef.current;
    const meanScore = s.formN > 0 ? Math.round(s.formSum / s.formN) : form;
    const cleanRatio = s.formN > 0 ? s.cleanFramesN / s.formN : 1;

    const repEntry = {
      videoName: videoFile?.name ?? "Uploaded Video",
      durationSec: duration,
      exerciseName: mode === "manual" ? manualExName : exerciseLabel,
      totalReps: reps,
      meanFormScore: meanScore,
      cleanFramesRatio: cleanRatio,
      cues: timestampedCues,
    };

    setReportData(repEntry);
    setShowReport(true);

    if (s.frames > 20) {
      saveSession({
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        durationSec: Math.round(duration),
        reps: [{ exercise: currentExerciseId, count: reps, meanFormScore: meanScore }],
        meanFormScore: meanScore,
        frames: s.frames,
        mode: "video",
        sourceName: videoFile?.name ?? "Uploaded Video",
        verdict: meanScore >= 75 ? "expert" : meanScore >= 50 ? "moderate" : "poor",
      });
      setSaved(true);
    }
  }, [currentExerciseId, duration, form, exerciseLabel, mode, reps, timestampedCues, videoFile]);

  // File picker handler
  const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleLoadVideo(file);
    }
    e.target.value = "";
  };

  // Cleanup on unmount
  useEffect(() => () => stop(), [stop]);

  const manualEx = EXERCISE_BY_ID[selected];
  const manualExName = manualEx?.name ?? "Exercise";

  return (
    <div className="space-y-4">
      {/* Hidden file input for uploading / changing video - always mounted */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*"
        onChange={onFileSelected}
        className="hidden"
      />

      {/* Top Header & Mode Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Movement Coach & Posture Check</h1>
          <p className="text-sm text-zinc-700">
            Real-time posture recognition, rep counting & form checking via webcam or uploaded video.
          </p>
        </div>

        {/* Source Tabs: Webcam vs Video Upload */}
        <div className="flex items-center rounded-xl bg-zinc-100 p-1 border border-zinc-200 shadow-2xs">
          <button
            onClick={() => {
              if (sourceTab !== "webcam") {
                stop();
                setSourceTab("webcam");
                setMirror(true);
                resetMetrics();
              }
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              sourceTab === "webcam"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Camera className="size-3.5" /> Live Camera
          </button>
          <button
            onClick={() => {
              if (sourceTab !== "upload") {
                stop();
                setSourceTab("upload");
                setMirror(false);
                resetMetrics();
              }
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              sourceTab === "upload"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Upload className="size-3.5" /> Upload Video
          </button>
        </div>
      </div>

      {/* Main Grid: Video Player + Analytics Sidebar */}
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
        {/* Left Column: Camera / Video Player */}
        <div className="space-y-3">
          <div className="card-strong overflow-hidden relative">
            <div className="relative aspect-[4/3] bg-zinc-950 flex items-center justify-center">
              <video
                ref={videoRef}
                className="absolute inset-0 w-full h-full object-contain bg-black"
                style={{ transform: mirror ? "scaleX(-1)" : "none" }}
                playsInline
                muted={sourceTab === "webcam" || !audio}
                onEnded={handleVideoEnded}
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                width={960}
                height={720}
              />

              {/* Upload Dropzone / Placeholder overlay when no video loaded */}
              {sourceTab === "upload" && !videoFile && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-zinc-900/90 backdrop-blur-xs">
                  <div className="size-16 rounded-2xl bg-indigo-500/20 text-indigo-400 grid place-items-center mb-4 border border-indigo-500/30">
                    <FileVideo className="size-8" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-1">Upload Video to Check Posture</h3>
                  <p className="text-xs text-zinc-400 max-w-sm mb-4 leading-relaxed">
                    Upload an MP4, MOV, or WebM recording. PhysioAI will analyze the movement, count repetitions, and score posture correctness frame-by-frame.
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 px-4 py-2 text-xs font-semibold text-white shadow-md cursor-pointer"
                    >
                      <Upload className="size-3.5" /> Choose Video File
                    </button>
                    <button
                      onClick={() => void handleLoadVideo("/samples/squat_sample.mp4", "Squat Sample Recording")}
                      className="flex items-center gap-2 rounded-xl border border-zinc-700 hover:bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
                    >
                      <Film className="size-3.5 text-emerald-400" /> Try Sample Squat Video
                    </button>
                  </div>
                </div>
              )}

              {/* Webcam Idle Placeholder */}
              {sourceTab === "webcam" && status === "idle" && (
                <div className="absolute inset-0 grid place-items-center bg-zinc-950/70 backdrop-blur-xs text-center px-6">
                  <div className="space-y-3 max-w-sm">
                    <Camera className="size-10 mx-auto text-zinc-400" />
                    <p className="text-sm text-zinc-200">
                      Position yourself facing the camera, standing ~2 m back so hips and feet are visible.
                    </p>
                    {saved && (
                      <p className="text-xs text-emerald-400 flex items-center justify-center gap-1">
                        <Save className="size-3" /> Session saved to progress
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Loading Status */}
              {status === "loading" && (
                <div className="absolute inset-0 grid place-items-center bg-zinc-950/80 backdrop-blur-xs text-center px-6">
                  <div className="space-y-2">
                    <div className="size-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-sm text-zinc-200">{progressMsg}…</p>
                  </div>
                </div>
              )}

              {/* Status HUD (Running) */}
              {status === "running" && (
                <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/60 backdrop-blur-md px-3 py-1 text-xs">
                  <span className="live-dot size-2 rounded-full bg-red-500" />
                  <span className="tabular-nums text-zinc-100">
                    {fps} fps · {Math.round(latency)} ms ONNX latency
                  </span>
                </div>
              )}
            </div>

            {/* Video File Timeline Scrubber (for uploaded videos) */}
            {sourceTab === "upload" && videoFile && (
              <div className="px-4 py-2.5 bg-zinc-900 border-t border-zinc-800 text-xs text-zinc-300 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>{formatSec(currentTime)}</span>
                  <span className="truncate max-w-[200px] text-zinc-300 font-sans font-medium">{videoFile.name}</span>
                  <span>{formatSec(duration)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleSeek(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>
            )}

            {/* Controls Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs border-t border-zinc-100 bg-white">
              <div className="flex items-center gap-2 flex-wrap">
                {/* Primary Action Button */}
                {sourceTab === "webcam" ? (
                  status === "running" ? (
                    <button
                      onClick={stop}
                      className="flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-500 px-3.5 py-1.5 font-medium text-white shadow-xs cursor-pointer"
                    >
                      <CircleStop className="size-3.5" /> Stop & Save
                    </button>
                  ) : (
                    <button
                      onClick={() => void startWebcam()}
                      disabled={status === "loading"}
                      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-600 px-3.5 py-1.5 font-semibold text-white hover:opacity-90 disabled:opacity-50 shadow-xs cursor-pointer"
                    >
                      <Camera className="size-3.5" /> Start Camera
                    </button>
                  )
                ) : (
                  <>
                    <button
                      onClick={() => void togglePlayVideo()}
                      disabled={!videoFile}
                      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-600 px-3.5 py-1.5 font-semibold text-white hover:opacity-90 disabled:opacity-40 shadow-xs cursor-pointer"
                    >
                      {status === "running" ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                      {status === "running" ? "Pause Check" : "Analyze Video"}
                    </button>
                    <button
                      onClick={() => { handleSeek(0); resetMetrics(); }}
                      disabled={!videoFile}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1.5 flex items-center gap-1 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                      title="Restart Video & Reset Counter"
                    >
                      <RotateCcw className="size-3.5" /> Restart
                    </button>
                  </>
                )}

                {/* Exercise Mode Selection */}
                <div className="flex rounded-lg overflow-hidden border border-zinc-200">
                  <button
                    onClick={() => setMode("auto")}
                    className={`px-2.5 py-1.5 flex items-center gap-1 cursor-pointer ${
                      mode === "auto" ? "bg-indigo-50 text-indigo-700 font-medium" : "text-zinc-600 hover:bg-zinc-50"
                    }`}
                  >
                    <Sparkles className="size-3" /> Auto
                  </button>
                  <button
                    onClick={() => { setMode("manual"); resetMetrics(); }}
                    className={`px-2.5 py-1.5 cursor-pointer ${
                      mode === "manual" ? "bg-indigo-50 text-indigo-700 font-medium" : "text-zinc-600 hover:bg-zinc-50"
                    }`}
                  >
                    Manual
                  </button>
                </div>

                <select
                  value={selected}
                  onChange={(e) => { setSelected(e.target.value); resetMetrics(); }}
                  disabled={mode === "auto"}
                  className="rounded-lg bg-zinc-50 border border-zinc-200 px-2 py-1.5 text-zinc-800 disabled:opacity-40 max-w-44 text-xs"
                >
                  {EXERCISES.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}{e.source === "extra" ? " (rule-based)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Secondary Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {sourceTab === "upload" && (
                  <>
                    <select
                      value={playbackRate}
                      onChange={(e) => {
                        const r = parseFloat(e.target.value);
                        setPlaybackRate(r);
                        if (videoRef.current) videoRef.current.playbackRate = r;
                      }}
                      className="rounded-lg bg-zinc-50 border border-zinc-200 px-2 py-1.5 text-zinc-700 text-xs font-mono"
                      title="Playback Speed for Technique Analysis"
                    >
                      <option value="0.5">0.5x (Slow-Mo)</option>
                      <option value="1">1.0x (Normal)</option>
                      <option value="1.5">1.5x</option>
                      <option value="2">2.0x</option>
                    </select>

                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1.5 flex items-center gap-1 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                      title="Upload a different video"
                    >
                      <Upload className="size-3.5" /> Change
                    </button>
                  </>
                )}

                <button
                  onClick={() => setMirror(!mirror)}
                  className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-1 text-xs cursor-pointer ${
                    mirror ? "bg-zinc-100 text-zinc-900 border-zinc-300 font-medium" : "border-zinc-200 text-zinc-600"
                  }`}
                  title="Toggle horizontal mirror"
                >
                  <RotateCw className="size-3.5" /> Mirror: {mirror ? "ON" : "OFF"}
                </button>

                <button
                  onClick={() => setAudio(!audio)}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 flex items-center gap-1 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  title="Toggle sound & coaching speech"
                >
                  {audio ? <Volume2 className="size-3.5 text-indigo-600" /> : <VolumeX className="size-3.5 text-zinc-400" />}
                </button>
              </div>
            </div>
          </div>

          {/* Posture Verdict Banner */}
          <PostureVerdictBanner
            formScore={form}
            expertProb={expertProb}
            activeCuesCount={cues.length}
          />
        </div>

        {/* Right Column: Real-time Analytics & Coaching Dashboard */}
        <div className="space-y-4">
          {/* Recognised Movement & Rep Counter Card */}
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                  {mode === "auto" ? "AI Identified Movement" : "Selected Movement"}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/exercises/${mode === "manual" ? selected : currentExerciseId}.png`}
                    alt="posture reference"
                    className="h-12 w-auto rounded-md border border-zinc-200 bg-zinc-50"
                  />
                  <div>
                    <p className="text-base font-bold text-zinc-900">
                      {mode === "manual" ? manualExName : exerciseLabel}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {mode === "auto" ? `Confidence: ${(confidence * 100).toFixed(0)}%` : "Manual enforcement"}
                    </p>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">Repetitions</p>
                <p className="text-4xl font-black tabular-nums text-gradient">{reps}</p>
              </div>
            </div>

            {mode === "auto" && probs.length > 0 && (
              <div className="mt-3 pt-3 border-t border-zinc-100">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1.5 font-semibold">
                  Exercise Ensemble Probabilities
                </p>
                <ProbBars probs={probs} classes={engineRef.current?.exerciseMeta.classes ?? []} />
              </div>
            )}
          </div>

          {/* Form Assessment Gauges */}
          <div className="card p-4 flex items-center justify-around gap-4">
            <Gauge value={form} label="Posture score" sublabel="autoencoder" />
            <div className="space-y-2.5">
              <StatPill label="Expert quality" value={`${Math.round(expertProb * 100)}%`} accent />
              <StatPill label="Ensemble conf." value={`${Math.round(confidence * 100)}%`} />
              <StatPill
                label="GRU temporal"
                value={gruProbs ? `${Math.round(Math.max(...gruProbs) * 100)}%` : "—"}
              />
            </div>
          </div>

          {/* Coaching Cues & Timestamped Flaw Log */}
          <div className="card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wider font-semibold text-zinc-600">
                {sourceTab === "upload" ? "Posture Check & Timestamp Log" : "Live Coaching Cues"}
              </p>
              {timestampedCues.length > 0 && (
                <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  {timestampedCues.length} events logged
                </span>
              )}
            </div>

            {sourceTab === "upload" ? (
              <TimestampedCueLog cues={timestampedCues} onSeek={handleSeek} />
            ) : (
              <CueList cues={cues} />
            )}
          </div>

          {/* Repetition Signal & Adaptive Thresholds */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs uppercase tracking-wider font-semibold text-zinc-600">
                Kinematic Rep Signal · {signal ? `${signal.v.toFixed(0)}°` : "—"}
              </p>
              <span className="text-[10px] font-mono text-zinc-500">
                {EXERCISE_BY_ID[mode === "manual" ? selected : currentExerciseId]?.repSignal}
              </span>
            </div>
            <div className="relative h-16">
              <SignalSpark signal={signal} />
            </div>
            <p className="mt-1.5 text-[10px] text-zinc-500">
              Joint angle motion wave with adaptive hysteresis (green line = peak, cyan line = inflection).
            </p>
          </div>

          {/* Button to view Report if video loaded */}
          {sourceTab === "upload" && videoFile && (
            <button
              onClick={() => {
                const s = statsRef.current;
                const meanScore = s.formN > 0 ? Math.round(s.formSum / s.formN) : form;
                const cleanRatio = s.formN > 0 ? s.cleanFramesN / s.formN : 1;
                setReportData({
                  videoName: videoFile.name,
                  durationSec: duration,
                  exerciseName: mode === "manual" ? manualExName : exerciseLabel,
                  totalReps: reps,
                  meanFormScore: meanScore,
                  cleanFramesRatio: cleanRatio,
                  cues: timestampedCues,
                });
                setShowReport(true);
              }}
              className="w-full py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs border border-indigo-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FileText className="size-4" /> View Full Video Posture Report
            </button>
          )}
        </div>
      </div>

      {/* Post-Analysis Video Assessment Report Modal / Card */}
      {showReport && reportData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs grid place-items-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl animate-in fade-in zoom-in-95 duration-200">
            <PostureReportCard
              videoName={reportData.videoName}
              durationSec={reportData.durationSec}
              exerciseName={reportData.exerciseName}
              totalReps={reportData.totalReps}
              meanFormScore={reportData.meanFormScore}
              cleanFramesRatio={reportData.cleanFramesRatio}
              cues={reportData.cues}
              onClose={() => setShowReport(false)}
              onReplay={() => {
                setShowReport(false);
                handleSeek(0);
                resetMetrics();
                void togglePlayVideo();
              }}
            />
          </div>
        </div>
      )}

      {/* Bottom privacy footer */}
      <p className="text-xs text-zinc-500 text-center pt-2">
        🔒 All video analysis and pose inference execute client-side via ONNX Runtime Web. No video files or landmarks ever leave your device.
      </p>
    </div>
  );
}

function SignalSpark({ signal }: { signal: { v: number; up: number; down: number } | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const historyRef = useRef<number[]>([]);

  useEffect(() => {
    if (!signal) return;
    historyRef.current.push(signal.v);
    if (historyRef.current.length > 160) historyRef.current.shift();
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: W, height: H } = canvas;
    ctx.clearRect(0, 0, W, H);
    const h = historyRef.current;
    if (h.length < 2) return;
    const min = Math.min(...h, signal.down) - 5;
    const max = Math.max(...h, signal.up) + 5;
    const y = (v: number) => H - ((v - min) / Math.max(1, max - min)) * H;

    // threshold lines
    ctx.strokeStyle = "rgba(52,211,153,0.5)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(0, y(signal.up)); ctx.lineTo(W, y(signal.up)); ctx.stroke();
    ctx.strokeStyle = "rgba(34,211,238,0.5)";
    ctx.beginPath(); ctx.moveTo(0, y(signal.down)); ctx.lineTo(W, y(signal.down)); ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    h.forEach((v, i) => {
      const x = (i / (h.length - 1)) * W;
      if (i === 0) ctx.moveTo(x, y(v)); else ctx.lineTo(x, y(v));
    });
    ctx.stroke();
  }, [signal]);

  return <canvas ref={ref} className="w-full h-16" width={480} height={64} />;
}
