/**
 * MediaPipe Pose Landmarker wrapper: camera lifecycle, per-frame detection,
 * and skeleton overlay drawing on a canvas.
 */
import type { PoseLandmarker } from "@mediapipe/tasks-vision";

export interface FramePose {
  /** normalised image landmarks (x,y in 0..1) for drawing */
  image: Array<{ x: number; y: number; z: number; visibility?: number }>;
  /** world landmarks (metres, hip-centred) for features */
  world: Array<{ x: number; y: number; z: number; visibility?: number }>;
}

export class PoseCamera {
  private landmarker: PoseLandmarker | null = null;
  lastVideoTime = -1;

  async initLandmarker(quality: "lite" | "full" = "lite") {
    if (this.landmarker) return;
    const vision = await import("@mediapipe/tasks-vision");
    const fileset = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const model =
      quality === "full"
        ? "/models/pose_landmarker_full.task"
        : "/models/pose_landmarker_lite.task";
    this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: model, delegate: "GPU" },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  async startWebcam(video: HTMLVideoElement, quality: "lite" | "full" = "lite") {
    await this.initLandmarker(quality);
    if (video.srcObject) {
      (video.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 960, height: 720, facingMode: "user" },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
  }

  async loadVideo(video: HTMLVideoElement, source: File | string, quality: "lite" | "full" = "lite"): Promise<void> {
    await this.initLandmarker(quality);
    if (video.srcObject) {
      (video.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    }
    this.lastVideoTime = -1;
    const srcUrl = typeof source === "string" ? source : URL.createObjectURL(source);
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onError);
        resolve();
      };
      const onError = (e: Event) => {
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onError);
        reject(new Error("Failed to load video metadata: " + String(e)));
      };
      video.addEventListener("loadedmetadata", onLoaded);
      video.addEventListener("error", onError);
      video.src = srcUrl;
      video.playsInline = true;
      video.load();
    });
  }

  async init(video: HTMLVideoElement, quality: "lite" | "full" = "lite") {
    await this.startWebcam(video, quality);
  }

  async switchQuality(video: HTMLVideoElement, quality: "lite" | "full") {
    this.landmarker?.close();
    this.landmarker = null;
    this.lastVideoTime = -1;
    if (video.srcObject) {
      await this.startWebcam(video, quality);
    } else {
      await this.initLandmarker(quality);
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number, force = false): FramePose | null {
    if (!this.landmarker || video.readyState < 2) return null;
    if (!force && video.currentTime === this.lastVideoTime) return null; // same frame
    this.lastVideoTime = video.currentTime;
    try {
      const res = this.landmarker.detectForVideo(video, timestampMs);
      const lm = res.landmarks?.[0];
      const wl = res.worldLandmarks?.[0];
      if (!lm || !wl) return null;
      return { image: lm, world: wl };
    } catch {
      return null;
    }
  }

  close() {
    this.landmarker?.close();
    this.landmarker = null;
  }

  /** Draw the skeleton overlay. Pose detection connections via MP indices. */
  draw(
    canvas: HTMLCanvasElement,
    pose: FramePose | null,
    opts: { mirror: boolean; accent: string; label?: string },
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: W, height: H } = canvas;
    ctx.clearRect(0, 0, W, H);
    if (!pose) return;

    // map MediaPipe landmark index -> the indices we track (subset of 33)
    const TRACKED = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
    const VIRTUAL: Array<[number, number]> = [
      // midpoints drawn as pseudo-joints: shoulders-mid, hips-mid
    ];
    const EDGES: Array<[number, number]> = [
      [11, 12], [11, 23], [12, 24], [23, 24],
      [11, 13], [13, 15], [12, 14], [14, 16],
      [23, 25], [25, 27], [24, 26], [26, 28],
    ];
    const px = (i: number) => {
      const lm = pose.image[i];
      const x = opts.mirror ? 1 - lm.x : lm.x;
      return [x * W, lm.y * H] as const;
    };

    ctx.lineWidth = 4;
    ctx.strokeStyle = opts.accent + "cc";
    ctx.shadowColor = opts.accent;
    ctx.shadowBlur = 8;
    for (const [a, b] of EDGES) {
      const [ax, ay] = px(a);
      const [bx, by] = px(b);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#e6edf7";
    for (const i of TRACKED) {
      const [x, y] = px(i);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [a, b] of VIRTUAL) {
      const [ax, ay] = px(a);
      const [bx, by] = px(b);
      ctx.beginPath();
      ctx.arc((ax + bx) / 2, (ay + by) / 2, 3, 0, Math.PI * 2);
      ctx.strokeStyle = opts.accent;
      ctx.stroke();
    }
  }
}
