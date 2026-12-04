import { NextResponse } from "next/server";
import { requireVisitAccess } from "@/lib/auth";
import { buildBundle } from "@/lib/fhir";
import { errorResponse } from "@/lib/http";
import { sendBundle } from "@/lib/send";
import { updateVisit } from "@/lib/store";

/**
 * POST /api/visits/[id]/send: sends the approved letter's bundle to the public
 * HAPI FHIR test server. Only synthetic sample visits: a pasted note could hold
 * real patient data, and anyone can read a public test server.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/visits/[id]/send">) {
  const access = await requireVisitAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const v = access.visit;
  if (!v.draft.result || !v.approved) return errorResponse({ title: "Approve it first", message: "Only an approved letter can be sent." }, 409);
  if (!v.sample) return errorResponse({ title: "Sample visits only", message: "The public test server is open to everyone, so only the synthetic sample visits are sent to it. Download the bundle instead." }, 403);
  const { result, call } = await sendBundle(buildBundle(v));
  const visit = await updateVisit(v.id, (x) => {
    x.sent = result;
    x.calls.push(call);
  });
  return NextResponse.json({ visit });
}
