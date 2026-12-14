import { z } from "zod";

export async function parseStrictJsonBody<T>(request: Request, schema: z.ZodType<T>) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { success: false as const, error: new z.ZodError([{ code: "custom", path: [], message: "Invalid JSON body" }]) };
  }
  return schema.safeParse(body);
}

export function parseStrictQuery<T>(request: Request, schema: z.ZodType<T>) {
  const params = new URL(request.url).searchParams;
  // URLSearchParams.get picks the first occurrence, as existing platform callers expect.
  const fields: Record<string, string> = Object.create(null);
  for (const [key, value] of params) {
    if (!Object.hasOwn(fields, key)) fields[key] = value;
  }
  return schema.safeParse(fields);
}
