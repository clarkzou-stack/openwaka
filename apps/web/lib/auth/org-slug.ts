/** Team slugs are hidden from users. Append a short random suffix to the ASCII name, or use the random part alone when there is no ASCII. */
export function organizationSlug(name: string, suffix: string): string {
  const cleaned = suffix.toLowerCase().replace(/[^a-z0-9]/g, "");
  const tail = cleaned.length >= 4 ? cleaned.slice(0, 8) : `${cleaned}xxxx`.slice(0, 4);
  const ascii = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
  if (!ascii) return tail;
  return `${ascii}-${tail}`;
}

function randomSlugSuffix(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

const SLUG_COLLISION_CODES = new Set(["ORGANIZATION_ALREADY_EXISTS", "ORGANIZATION_SLUG_ALREADY_TAKEN"]);

/** Slug collisions on create return ORGANIZATION_ALREADY_EXISTS. Only check and update use ORGANIZATION_SLUG_ALREADY_TAKEN. */
function isOrganizationSlugCollision(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && SLUG_COLLISION_CODES.has(code);
}

/** Retry a slug collision once with a new suffix. Return the second failure to the caller. */
export async function createOrganizationRetryingSlugCollision<T extends { error: unknown }>(
  create: (slug: string) => Promise<T>,
  name: string,
  nextSuffix: () => string = randomSlugSuffix,
): Promise<T> {
  const first = await create(organizationSlug(name, nextSuffix()));
  if (!isOrganizationSlugCollision(first.error)) return first;
  return create(organizationSlug(name, nextSuffix()));
}
