/** Teams have two roles. Only admin can change team-wide configuration. */
export function isOrgAdminRole(role: string | null | undefined): boolean {
  return role === "admin";
}
