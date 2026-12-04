import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, NotebookText, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { blockingIssues } from "@/lib/issues";
import { formatDay, STATUS_LABELS, visitStatus } from "@/lib/format";
import { LETTER_LABELS } from "@/lib/sections";
import { specialtyLabel } from "@/lib/specialties";
import { listProviders, listVisits } from "@/lib/store";
import type { Visit } from "@/lib/types";

export default async function HomePage() {
  await connection();
  const user = await requirePageUser();
  const isAdmin = user.role === "admin";
  const all = await listVisits();
  // Providers see only their own visits; the admin sees everyone's (read only).
  const visits = isAdmin ? all : all.filter((v) => v.provider.id === user.id);
  const activeIds = new Set((await listProviders()).map((p) => p.id));

  return (
    <div className="flex flex-col">
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 pt-10 pb-12 md:flex-row md:items-end md:justify-between">
        <PageHeading before={isAdmin ? "All referral" : "Referral"} highlight="letters">
          Turn a visit note into a referral letter to a specialist, or a consult letter back to the referring doctor. Every sentence is checked against the note before you approve it.
        </PageHeading>
        {isAdmin ? null : <ButtonLink href="/visits/new">New letter</ButtonLink>}
      </section>

      <section className="bg-cream">
        <div className="mx-auto w-full max-w-[1200px] px-6 py-12">
          {visits.length === 0 ? <EmptyState isAdmin={isAdmin} /> : <VisitList visits={visits} activeIds={activeIds} />}
        </div>
      </section>
    </div>
  );
}

function VisitList({ visits, activeIds }: { visits: Visit[]; activeIds: Set<string> }) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Visits">
      {visits.map((v) => {
        const status = visitStatus(v);
        const problems = v.draft.result ? blockingIssues(v.draft.result.issues).length : 0;
        return (
          <li key={v.id}>
            <Link
              href={`/visits/${v.id}`}
              className="group grid grid-cols-1 gap-3 rounded-[16px] border border-fog bg-paper p-5 hover:border-silver md:grid-cols-[1.4fr_1fr_1.4fr_auto] md:items-center md:gap-6 md:px-6"
            >
              <div className="flex flex-col gap-1">
                <span className="text-[16px] font-medium">{v.patient.name}</span>
                <span className="text-[14px] text-graphite">
                  {v.setting} · {formatDay(v.visitDate)}
                </span>
              </div>
              <div className="flex flex-col gap-1 text-[14px]">
                <span>
                  {v.provider.name}, {v.provider.credentials}
                </span>
                <span className="text-graphite">{activeIds.has(v.provider.id) ? v.provider.specialty : "Former provider"}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={status === "approved" || status === "sent" ? "fog" : "outline"}>{STATUS_LABELS[status]}</Badge>
                <Badge tone="outline">
                  {LETTER_LABELS[v.letterType]} · {specialtyLabel(v.specialty)}
                </Badge>
                {problems && status === "review" ? (
                  <Badge tone="sky">
                    <TriangleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {problems} to check
                  </Badge>
                ) : null}
                {v.demo ? <Badge>Demo</Badge> : null}
              </div>
              <ArrowRight aria-hidden className="hidden h-5 w-5 text-graphite transition group-hover:translate-x-0.5 md:block" strokeWidth={1.5} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function EmptyState({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-[16px] bg-paper px-6 py-16 text-center">
      <NotebookText aria-hidden className="h-8 w-8 text-graphite" strokeWidth={1.5} />
      <h2 className="text-[24px] font-medium tracking-[-0.02em]">No letters yet</h2>
      {isAdmin ? null : (
        <>
          <p className="max-w-md text-graphite">Start with one of the sample visits, or paste a visit note of your own.</p>
          <ButtonLink href="/visits/new">Write your first letter</ButtonLink>
        </>
      )}
    </div>
  );
}
