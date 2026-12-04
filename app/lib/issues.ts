import type { Issue } from "./types";

/** Issues the clinician must read before approving. `cited` is informational. */
export function blockingIssues(issues: Issue[]): Issue[] {
  return issues.filter((i) => i.check !== "cited");
}

/** Issues a rewrite can fix (the rest need the clinician). */
export function rewritableIssues(issues: Issue[]): Issue[] {
  return blockingIssues(issues).filter((i) => !i.noRewrite);
}
