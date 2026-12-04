import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintBar } from "@/components/visit/PrintBar";
import { canView, requirePageUser } from "@/lib/auth";
import { getClinic } from "@/lib/clinic";
import { greeting, LETTER_LABELS, letterPlainText, longDay, notDocumented, opening, sectionTitle, signature, urgencyLine } from "@/lib/sections";
import { specialtyLabel } from "@/lib/specialties";
import { getVisit } from "@/lib/store";

/** The letter: letterhead, print-ready (Print, or Save as PDF in the print dialog). A letter not yet approved carries a draft banner. */
export default async function LetterPage({ params }: PageProps<"/letter/[id]">) {
  await connection();
  const user = await requirePageUser();
  const { id } = await params;
  const visit = await getVisit(id);
  if (!visit || !canView(user, visit) || !visit.draft.result) notFound();
  const d = visit.draft.result;
  const clinic = getClinic();
  const label = specialtyLabel(d.specialty);
  const nd = notDocumented(d);

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 px-6 py-10 font-serif print:max-w-none print:px-0 print:py-0">
      <PrintBar text={letterPlainText(visit, d, clinic, label)} approved={Boolean(visit.approved)} backHref={`/visits/${visit.id}`} />
      {!visit.approved ? <p className="rounded-[16px] border border-ink p-4 font-sans text-[15px] font-medium">Draft: not approved yet. Do not send this letter.</p> : null}
      <header className="flex flex-col gap-1 border-b border-ink pb-4 font-sans">
        <p className="text-[22px] font-medium tracking-[-0.02em]">{clinic.name}</p>
        {clinic.address ? <p className="text-[13px] text-graphite">{clinic.address}</p> : null}
        <p className="text-[13px] text-graphite">{[clinic.phone && `Phone ${clinic.phone}`, clinic.fax && `Fax ${clinic.fax}`].filter(Boolean).join(" · ")}</p>
      </header>
      <div className="flex flex-col gap-1 text-[16px]">
        <p>{longDay(visit.visitDate)}</p>
        <p className="pt-3">
          {d.recipient.name}
          {d.recipient.practice ? <br /> : null}
          {d.recipient.practice}
        </p>
        <p className="pt-3 font-sans text-[14px] font-semibold">
          {LETTER_LABELS[d.letterType]} · {label}
        </p>
        <p className="font-sans text-[14px]">
          Re: {visit.patient.name}
          {visit.patient.dob ? `, DOB ${longDay(visit.patient.dob)}` : ""}
        </p>
        {d.letterType === "referral" ? <p className="font-sans text-[14px] font-semibold">{urgencyLine(d.urgency)}</p> : null}
      </div>
      <div className="flex flex-col gap-4 text-[16px] leading-relaxed">
        <p>{greeting(d.recipient)}</p>
        <p>{opening(d.letterType, visit.patient.name, label)}</p>
        {d.sections
          .filter((s) => s.sentences.length)
          .map((s) => (
            <section key={s.key} className="flex flex-col gap-1 break-inside-avoid">
              <h2 className="font-sans text-[13px] font-semibold tracking-[0.04em] uppercase">{sectionTitle(d.letterType, s.key)}</h2>
              <p>{s.sentences.map((x) => x.text).join(" ")}</p>
            </section>
          ))}
        {nd.length ? (
          <section className="flex flex-col gap-1 break-inside-avoid">
            <h2 className="font-sans text-[13px] font-semibold tracking-[0.04em] uppercase">Not documented in the note</h2>
            <ul className="list-disc pl-5">
              {nd.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ) : null}
        <div className="flex flex-col pt-2">
          <p>Sincerely,</p>
          <div className="h-10" />
          {signature(visit, label).map((line, i) => (
            <p key={line} className={i === 0 ? "font-medium" : "text-[14px] text-graphite"}>
              {line}
            </p>
          ))}
        </div>
      </div>
      {visit.approved ? (
        <footer className="border-t border-fog pt-3 font-sans text-[12px] text-graphite">
          Reviewed and approved by {visit.approved.by} on {longDay(visit.approved.at.slice(0, 10))}. Drafted with Sully from the visit note.
        </footer>
      ) : null}
    </div>
  );
}
