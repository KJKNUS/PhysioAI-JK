/**
 * POST /api/sync — copy freshly trained models/figures/wasm into the app
 * (runs web/scripts/sync-assets.mjs). Static files under public/ are served
 * from disk, so the app picks up new models without a rebuild.
 */
import { execFile } from "child_process";
import path from "path";
import { promisify } from "util";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const run = promisify(execFile);

export async function POST() {
  try {
    const script = path.join(process.cwd(), "scripts", "sync-assets.mjs");
    const { stdout } = await run(process.execPath, [script], { cwd: process.cwd() });
    return Response.json({ ok: true, output: stdout });
  } catch (e) {
    return Response.json({ ok: false, output: String(e) }, { status: 500 });
  }
}
