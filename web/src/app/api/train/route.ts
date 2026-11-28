/**
 * Live training endpoint: spawns the real Python pipeline and streams its
 * output line-by-line to the browser as NDJSON events.
 *
 * GET /api/train?steps=prepare,ensembles,gru,autoencoder,figures
 *
 * Events: {type:"start"} {type:"step",name} {type:"log",line}
 *         {type:"done"} {type:"error",message}
 *
 * One training run at a time (module-level lock). Runs the same
 * run_all.py used from the terminal — no simulation.
 */
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

let running = false;

const STEP_ARGS: Record<string, string[]> = {
  prepare: ["--skip-prepare=false", "--only=prepare"],
  ensembles: ["--skip-prepare", "--only=ensembles"],
  gru: ["--skip-prepare", "--only=GRU"],
  autoencoder: ["--skip-prepare", "--only=autoencoder"],
  figures: ["--skip-prepare", "--only=figures"],
};

export async function GET(req: NextRequest) {
  const webDir = process.cwd();
  const root = path.resolve(webDir, "..");
  const py = path.join(root, ".venv", "bin", "python");
  const trainingDir = path.join(root, "training");
  const isAvailable = fs.existsSync(py);

  // Quick health check / capability probe
  if (req.nextUrl.searchParams.get("check") === "1") {
    return Response.json({
      available: isAvailable,
      running,
      isLocal: isAvailable,
    });
  }

  if (running) {
    return new Response(
      JSON.stringify({ type: "error", message: "a training run is already in progress" }),
      { status: 409, headers: { "Content-Type": "application/json" } },
    );
  }
  const requested = (req.nextUrl.searchParams.get("steps") ?? "autoencoder")
    .split(",").map((s) => s.trim()).filter((s) => s in STEP_ARGS);
  if (!requested.length) {
    return new Response(
      JSON.stringify({ type: "error", message: "no valid steps requested" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  if (!fs.existsSync(py)) {
    return new Response(
      JSON.stringify({
        type: "error",
        message: "Python virtual environment (.venv) not found. Live retraining requires running locally with Python 3.12 (see README.md quickstart).",
      }),
      { status: 404, headers: { "Content-Type": "application/json" } },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      running = true;
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      send({ type: "start", steps: requested });

      try {
        for (const step of requested) {
          // sequential steps; each run_all invocation logs its own transcript
          // (and appends to reports/training_log.txt for the evidence pack)
          const args = ["run_all.py", ...STEP_ARGS[step]];
          await new Promise<void>((resolve) => {
            send({ type: "step", name: step });
            const child = spawn(py, args, { cwd: trainingDir });
            const pipe = (chunk: Buffer) => {
              for (const line of chunk.toString().split("\n")) {
                const t = line.trim();
                if (t) send({ type: "log", line: t });
              }
            };
            child.stdout.on("data", pipe);
            child.stderr.on("data", pipe);
            child.on("close", (code) => {
              if (code !== 0) {
                send({ type: "error", message: `${step} exited with code ${code}` });
                controller.close();
                running = false;
                return;
              }
              resolve();
            });
            child.on("error", (err) => {
              send({ type: "error", message: String(err) });
              controller.close();
              running = false;
            });
          });
          if (!controller.desiredSize && controller.desiredSize !== null) break;
        }
        send({ type: "done" });
        controller.close();
      } finally {
        running = false;
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
