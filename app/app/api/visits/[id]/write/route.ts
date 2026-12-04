import { after, NextResponse } from "next/server";
import { requireVisitAccess } from "@/lib/auth";
import { errorResponse, parseLetterType, parseRecipient, readJsonBody } from "@/lib/http";
import { claimRun, runLetter } from "@/lib/pipeline";
import { isSpecialty } from "@/lib/specialties";
import { getVisit, updateVisit } from "@/lib/store";

export const maxDuration = 120;

/**
 * POST /api/visits/[id]/write: pull out the facts (Text to JSON, once per note),
 * write the letter (M1) and check it. Optional {letterType, specialty, recipient}
 * changes the settings first. Returns at once; the page polls GET /api/visits/[id].
 * Owner only. A second request while one is running gets 409.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/visits/[id]/write">) {
  const access = await requireVisitAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const body = (await readJsonBody(request)) ?? {};
  const letterType = parseLetterType(body.letterType);
  const specialty = typeof body.specialty === "string" && isSpecialty(body.specialty) ? body.specialty : undefined;
  const recipient = parseRecipient(body.recipient);
  if (body.recipient !== undefined && !recipient) return errorResponse({ title: "Check the recipient", message: "Add who the letter is to." });
  if (!(await claimRun(access.visit.id))) return errorResponse({ title: "Already running", message: "This letter is already being written." }, 409);
  if (letterType || specialty || recipient) {
    await updateVisit(access.visit.id, (v) => {
      if (letterType) v.letterType = letterType;
      if (specialty) v.specialty = specialty;
      if (recipient) v.recipient = recipient;
    });
  }
  after(() => runLetter(access.visit.id));
  return NextResponse.json({ visit: await getVisit(access.visit.id) });
}
