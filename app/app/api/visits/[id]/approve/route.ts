import { NextResponse } from "next/server";
import { requireVisitAccess } from "@/lib/auth";
import { blockingIssues } from "@/lib/checks";
import { errorResponse, readJsonBody } from "@/lib/http";
import { updateVisit } from "@/lib/store";

/**
 * POST /api/visits/[id]/approve: the clinician signs off. With open check
 * problems, {acknowledge: true} is required (the clinician confirms they read them).
 * DELETE takes the approval back.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/visits/[id]/approve">) {
  const access = await requireVisitAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const draft = access.visit.draft.result;
  if (!draft || access.visit.draft.status === "running") return errorResponse({ title: "Nothing to approve", message: "Write the letter first." }, 409);
  const open = blockingIssues(draft.issues).length;
  const body = await readJsonBody(request);
  if (open && body?.acknowledge !== true) {
    return errorResponse({ title: "Check the flagged items", message: `${open} check${open === 1 ? " has" : "s have"} a problem. Read them, fix or accept them, then approve.` });
  }
  const visit = await updateVisit(access.visit.id, (v) => {
    v.approved = { by: `${access.user.name}${v.provider.credentials ? `, ${v.provider.credentials}` : ""}`, at: new Date().toISOString(), acknowledgedIssues: open };
  });
  return NextResponse.json({ visit });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/visits/[id]/approve">) {
  const access = await requireVisitAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const visit = await updateVisit(access.visit.id, (v) => {
    v.approved = undefined;
    v.sent = undefined;
  });
  return NextResponse.json({ visit });
}
