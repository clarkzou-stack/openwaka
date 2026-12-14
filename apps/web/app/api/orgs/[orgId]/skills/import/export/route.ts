import { GET as getExport } from "../../[name]/export/route";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orgId: string }> };

/** `import` is a valid skill name, and the static `import` segment takes its place in the path: this exports that skill. */
export async function GET(request: Request, { params }: Params) {
  const { orgId } = await params;
  return getExport(request, { params: Promise.resolve({ orgId, name: "import" }) });
}
