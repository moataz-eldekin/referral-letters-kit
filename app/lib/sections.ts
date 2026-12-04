/**
 * Letter layout shared by the server and the browser: section titles, urgency
 * labels and the fixed app text (greeting, opening, urgency line, signature).
 * The model never writes any of these.
 */
import type { Clinic } from "./clinic";
import type { FactKind, Letter, LetterType, Recipient, SectionKey, Urgency, Visit } from "./types";

type SectionDef = { key: SectionKey; title: string; kinds: FactKind[]; rule: string };

export const SECTIONS: Record<LetterType, SectionDef[]> = {
  referral: [
    { key: "reason", title: "Reason for referral", kinds: ["reason", "assessment"], rule: "Why you are referring the patient and the working diagnosis or assessment, with every detail of it." },
    { key: "question", title: "Question for you", kinds: ["question"], rule: "The question for the specialist, written as a direct question that ends with a question mark." },
    { key: "history", title: "Relevant history", kinds: ["history"], rule: "Relevant history. Keep every side (left, right), body part and date exactly." },
    { key: "findings", title: "Results and findings", kinds: ["result", "negative"], rule: "Every result with its value and its date, and every pertinent negative, kept as a negative." },
    { key: "tried", title: "Already tried", kinds: ["tried"], rule: "Treatments and workup already tried, and how they went." },
    { key: "medicines", title: "Medicines", kinds: ["medicine"], rule: "Every medicine with dose and frequency. Say which were started, stopped or changed." },
    { key: "allergies", title: "Allergies", kinds: ["allergy"], rule: "Every allergy with its reaction, or no known drug allergies if a fact says so." },
    { key: "plan", title: "Plan while waiting", kinds: ["plan", "follow_up"], rule: "What the referring clinician and the patient will do meanwhile, and follow-up." },
  ],
  consult: [
    { key: "reason", title: "Reason for consultation", kinds: ["reason", "question"], rule: "Why the patient was referred and the question you were asked." },
    { key: "findings", title: "Findings", kinds: ["history", "result", "negative", "tried"], rule: "What you found: history, every result with its value and date, and every pertinent negative, kept as a negative." },
    { key: "assessment", title: "Assessment", kinds: ["assessment"], rule: "Your assessment. It answers the question you were asked." },
    { key: "recommendations", title: "Recommendations", kinds: ["plan"], rule: 'Each recommendation, saying who does it: "I will..." for you (the consultant), "Please..." for the referring doctor, "The patient should..." for the patient.' },
    { key: "medicines", title: "Medicines", kinds: ["medicine", "allergy"], rule: "Every medicine with dose and frequency. Say plainly which you started, stopped or changed. Allergies too." },
    { key: "plan", title: "Follow-up", kinds: ["follow_up"], rule: "When and where the patient is seen next." },
  ],
};

export function sectionOrder(letterType: LetterType): SectionKey[] {
  return SECTIONS[letterType].map((s) => s.key);
}

export function sectionTitle(letterType: LetterType, key: SectionKey): string {
  return SECTIONS[letterType].find((s) => s.key === key)?.title ?? key;
}

export const LETTER_LABELS: Record<LetterType, string> = { referral: "Referral letter", consult: "Consult letter" };

export const URGENCY_LABELS: Record<Urgency, string> = { routine: "Routine", urgent: "Urgent", asap: "As soon as possible", stat: "Emergency (same day)" };


export function greeting(recipient: Recipient): string {
  const name = recipient.name.trim();
  return `Dear ${name || "Colleague"},`;
}

export function opening(letterType: LetterType, patientName: string, specialtyLabel: string): string {
  return letterType === "referral"
    ? `Thank you for seeing ${patientName} in ${specialtyLabel.toLowerCase()}.`
    : `Thank you for referring ${patientName}. Here is my consultation.`;
}

export function urgencyLine(level: Letter["urgency"]): string {
  if (!level) return "Urgency: not stated in the note";
  const label = URGENCY_LABELS[level.level];
  let detail = level.text;
  // "Urgent: urgent, please see within 2 weeks" -> "please see within 2 weeks"
  for (let i = 0; i < 2; i++) detail = detail.replace(new RegExp(`^${label}:?\\s*`, "i"), "").replace(/^[,;\s]+/, "").trim();
  return `Urgency: ${label}${detail && detail.toLowerCase() !== label.toLowerCase() ? ` (${detail})` : ""}`;
}

/** Age in whole years on the visit date, from YYYY-MM-DD strings. */
export function ageOn(dob: string | undefined, day: string): number | null {
  const a = dob?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const b = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!a || !b) return null;
  let age = +b[1] - +a[1];
  if (+b[2] < +a[2] || (+b[2] === +a[2] && +b[3] < +a[3])) age--;
  return age >= 0 && age < 130 ? age : null;
}

/** "2026-11-02" -> "November 2, 2026" (no time zone shift). */
export function longDay(day: string): string {
  const m = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return day;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** The signature. A consult letter is signed in the consulting specialty. */
export function signature(visit: Pick<Visit, "provider" | "letterType">, specialtyLabel?: string): string[] {
  const p = visit.provider;
  const role = visit.letterType === "consult" && specialtyLabel ? specialtyLabel : p.specialty;
  return [`${p.name}${p.credentials ? `, ${p.credentials}` : ""}`, role, p.npi ? `NPI ${p.npi}` : ""].filter(Boolean);
}

export function notDocumented(letter: Letter): string[] {
  return letter.checklist.filter((c) => c.status === "not_documented").map((c) => c.item);
}

/** The whole letter as plain text: for copying, and for the FHIR DocumentReference. */
export function letterPlainText(visit: Visit, letter: Letter, clinic: Clinic, specialtyLabel: string): string {
  const nd = notDocumented(letter);
  const head = [clinic.name, clinic.address, [clinic.phone && `Phone ${clinic.phone}`, clinic.fax && `Fax ${clinic.fax}`].filter(Boolean).join(" · ")].filter(Boolean);
  const patient = `Re: ${visit.patient.name}${visit.patient.dob ? `, DOB ${longDay(visit.patient.dob)}` : ""}`;
  return [
    ...head,
    "",
    longDay(visit.visitDate),
    `To: ${letter.recipient.name}${letter.recipient.practice ? `, ${letter.recipient.practice}` : ""} (${specialtyLabel})`,
    patient,
    ...(letter.letterType === "referral" ? [urgencyLine(letter.urgency)] : []),
    "",
    greeting(letter.recipient),
    "",
    opening(letter.letterType, visit.patient.name, specialtyLabel),
    ...letter.sections.filter((s) => s.sentences.length).flatMap((s) => ["", sectionTitle(letter.letterType, s.key), s.sentences.map((x) => x.text).join(" ")]),
    ...(nd.length ? ["", "Not documented in the note", ...nd.map((x) => `- ${x}`)] : []),
    "",
    "Sincerely,",
    ...signature(visit, specialtyLabel),
  ].join("\n");
}
