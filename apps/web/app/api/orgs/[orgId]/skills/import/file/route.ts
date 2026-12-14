import { GET as getFile, PUT as putFile } from "../../[name]/file/route";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orgId: string }> };

/** `import` is a valid skill name, and the static `import` segment takes its place in the path: these read and save that skill's files. */
export async function GET(request: Request, { params }: Params) {
  const { orgId } = await params;
  return getFile(request, { params: Promise.resolve({ orgId, name: "import" }) });
}

export async function PUT(request: Request, { params }: Params) {
  const { orgId } = await params;
  return putFile(request, { params: Promise.resolve({ orgId, name: "import" }) });
}
