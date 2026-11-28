/** Local session persistence (localStorage). */

export interface SessionRep {
  exercise: string;
  count: number;
  meanFormScore: number;
}

export interface SessionRecord {
  id: string;
  date: string; // ISO
  durationSec: number;
  reps: SessionRep[];
  meanFormScore: number;
  frames: number;
  mode: "auto" | "manual" | "video";
  sourceName?: string;
  verdict?: "expert" | "moderate" | "poor";
  cuesSummary?: string[];
}

const KEY = "physio-ai-sessions";

export function loadSessions(): SessionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(rec: SessionRecord) {
  const all = loadSessions();
  all.push(rec);
  window.localStorage.setItem(KEY, JSON.stringify(all.slice(-200)));
}

export function deleteSession(id: string) {
  const all = loadSessions().filter((s) => s.id !== id);
  window.localStorage.setItem(KEY, JSON.stringify(all));
}
