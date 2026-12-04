import { NextResponse } from "next/server";
import { requireVisitAccess } from "@/lib/auth";
import { buildBundle } from "@/lib/fhir";
import { errorResponse } from "@/lib/http";

/** GET /api/visits/[id]/fhir: the FHIR R4 bundle for the letter, as a download. Free, plain code. */
export async function GET(request: Request, ctx: RouteContext<"/api/visits/[id]/fhir">) {
  const access = await requireVisitAccess((await ctx.params).id);
  if (access instanceof NextResponse) return access;
  if (!access.visit.draft.result) return errorResponse({ title: "Nothing to build", message: "Write the letter first." }, 409);
  const bundle = buildBundle(access.visit);
  const download = new URL(request.url).searchParams.has("download");
  return new NextResponse(JSON.stringify(bundle, null, 2), {
    headers: {
      "Content-Type": "application/fhir+json",
      ...(download ? { "Content-Disposition": `attachment; filename="referral-${access.visit.id.slice(0, 8)}.fhir.json"` } : {}),
    },
  });
}
