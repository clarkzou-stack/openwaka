import { z } from "zod";

export const MeOrganizationSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  logo: z.string().nullable(),
  timeZone: z.string().nullable(),
}).strict();
export type MeOrganization = z.infer<typeof MeOrganizationSchema>;

export const MeContextResponseSchema = z.object({
  userId: z.string(),
  orgId: z.string().nullable(),
  role: z.string().nullable(),
  organizations: z.array(MeOrganizationSchema),
  /** Whether this deployment accepts a new team now (lib/auth/team-limit.ts). */
  canCreateTeam: z.boolean(),
}).strict();
export type MeContextBody = z.infer<typeof MeContextResponseSchema>;

export const MeErrorSchema = z.object({ error: z.literal("unauthorized") }).strict();
export type MeError = z.infer<typeof MeErrorSchema>;
