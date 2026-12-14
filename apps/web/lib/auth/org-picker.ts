type OrgPickerRow = { id: string; name: string; role: string };

export type OrgPickerResult =
  | { kind: "login" }
  | { kind: "error" }
  | { kind: "onboarding" }
  | { kind: "list"; rows: OrgPickerRow[] };

/**
 * Redirect to sign-in on 401. Read the team list only on 200 and start team creation only for an empty list. Treat
 * other statuses as load failures.
 */
export function organizationPickerResult(status: number, organizations: unknown): OrgPickerResult {
  if (status === 401) return { kind: "login" };
  if (status !== 200) return { kind: "error" };
  const rows = Array.isArray(organizations)
    ? organizations.flatMap((org): OrgPickerRow[] => {
        if (!org || typeof org !== "object") return [];
        const row = org as { id?: unknown; name?: unknown; role?: unknown };
        if (typeof row.id !== "string" || typeof row.name !== "string") return [];
        return [
          {
            id: row.id,
            name: row.name,
            role: typeof row.role === "string" && row.role ? row.role : "member",
          },
        ];
      })
    : [];
  if (rows.length === 0) return { kind: "onboarding" };
  return { kind: "list", rows };
}
