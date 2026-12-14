/**
 * The workbench consumes this marker from session storage to confirm a team join.
 */
export type FirstVisit = { kind: "created" } | { kind: "joined"; team: string };

const KEY = "waka_first_visit";

export function markFirstVisit(visit: FirstVisit): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(visit));
  } catch {
    // Storage may be blocked by the browser.
  }
}

function parse(raw: string | null): FirstVisit | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { kind?: unknown; team?: unknown };
    if (value.kind === "created") return { kind: "created" };
    if (value.kind === "joined" && typeof value.team === "string") return { kind: "joined", team: value.team };
  } catch {}
  return null;
}

/** Read and clear the value from an effect. */
export function takeFirstVisit(): FirstVisit | null {
  try {
    const visit = parse(window.sessionStorage.getItem(KEY));
    window.sessionStorage.removeItem(KEY);
    return visit;
  } catch {
    return null;
  }
}
