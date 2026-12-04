import { NextResponse } from "next/server";
import { requireVisitAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { recheck } from "@/lib/pipeline";
import { updateVisit } from "@/lib/store";

/**
 * PATCH /api/visits/[id]/letter: the clinician edits or removes sentences.
 *   {edits: [{id, text}], remove: [id]}
 * The checks run again (plain code, free) and any approval is cleared.
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/visits/[id]/letter">) {
  const access = await requireVisitAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const draft = access.visit.draft.result;
  if (!draft || access.visit.draft.status === "running") return errorResponse({ title: "Nothing to edit", message: "Write the letter first." }, 409);
  const body = await readJsonBody(request);
  const edits = Array.isArray(body?.edits) ? (body.edits as Array<{ id?: unknown; text?: unknown }>) : [];
  const remove = new Set(Array.isArray(body?.remove) ? (body.remove as unknown[]).map(String) : []);
  const map = new Map(edits.map((e) => [String(e.id), String(e.text ?? "").replace(/\s+/g, " ").trim().slice(0, 600)]));
  for (const [id, text] of map) if (!text) return errorResponse({ title: "Empty sentence", message: `Sentence ${id} is empty. Remove it instead.` });
  const sections = draft.sections.map((s) => ({
    ...s,
    sentences: s.sentences
      .filter((x) => !remove.has(x.id))
      .map((x) => (map.has(x.id) && map.get(x.id) !== x.text ? { ...x, text: map.get(x.id)!, edited: true } : x)),
  }));
  const visit = await updateVisit(access.visit.id, (v) => {
    v.draft.result = recheck(v, sections);
    v.approved = undefined;
    v.sent = undefined;
  });
  return NextResponse.json({ visit });
}
