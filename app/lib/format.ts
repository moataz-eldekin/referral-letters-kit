import type { Visit } from "./types";
import { blockingIssues } from "./issues";

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** "2026-08-14" -> "Aug 14, 2026" (no time zone shift). */
export function formatDay(day: string): string {
  const m = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return day;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}


export type VisitStatus = "new" | "writing" | "review" | "ready" | "approved" | "sent" | "error";

export function visitStatus(v: Pick<Visit, "draft" | "approved" | "sent">): VisitStatus {
  if (v.draft.status === "running") return "writing";
  if (v.draft.status === "error") return "error";
  if (!v.draft.result) return "new";
  if (v.sent?.ok) return "sent";
  if (v.approved) return "approved";
  return blockingIssues(v.draft.result.issues).length ? "review" : "ready";
}

export const STATUS_LABELS: Record<VisitStatus, string> = {
  new: "Not written",
  writing: "Writing",
  review: "Needs review",
  ready: "Checks passed",
  approved: "Approved",
  sent: "Sent to test server",
  error: "Needs attention",
};
