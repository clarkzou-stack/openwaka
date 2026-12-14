/**
 * The workbench reads from Postgres, with no demo switch or localStorage seed.
 * Send signed-out users to /login and users without a team to team creation.
 */
export type MeAvailability = "loading" | "ready" | "unavailable";

export type WorkbenchGate = "loading" | "signed-out" | "needs-org" | "ready" | "error";

export function decideWorkbenchGate(state: MeAvailability, reason?: string): WorkbenchGate {
  if (state === "loading") return "loading";
  if (state === "ready") return "ready";
  if (reason === "not signed in") return "signed-out";
  if (reason === "no organization") return "needs-org";
  return "error";
}
