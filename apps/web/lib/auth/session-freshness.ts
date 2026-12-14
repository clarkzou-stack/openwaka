const FRESH_SESSION_MAX_AGE_MS = 15 * 60 * 1000;

export function isFreshAuthSession(createdAt: Date | null, now = Date.now()): boolean {
  if (!createdAt) return false;
  const age = now - createdAt.getTime();
  return age >= 0 && age <= FRESH_SESSION_MAX_AGE_MS;
}
