/**
 * Step 4: plain-code checks on the letter. No model is involved here.
 *
 *   cited      every sentence states at least one fact from the note (others were removed)
 *   coverage   every fact pulled from the note is in the letter
 *   numbers    every number in a sentence is in the facts that sentence cites (so an old
 *              result's date cannot drift onto a new result), and every result keeps its value
 *   sides      every "left" or "right" in a sentence is in the facts it cites
 *   medicines  each medicine is named with its dose; started, stopped or changed is said;
 *              no medicine appears that the facts do not name
 *   allergies  each allergy is named; no allergy appears that the facts do not list
 *   question   the referral asks the specialist a question (a consult letter answers it)
 *   urgency    any word about timing in the letter matches the urgency in the note
 *   negatives  pertinent negatives are kept, with their negative word
 *   added      no "indicating", "suggesting", "due to" unless the cited facts say it
 *   checklist  the specialty checklist: items the note does not document are printed as
 *              "Not documented" and must not appear in the letter
 */
import { normalizeForMatch } from "./quote";
import { DRUGS } from "./drugs";
import { runChecklist, undocumentedPatterns } from "./specialties";
import type { CheckId, CheckResult, ChecklistItem, Fact, Issue, Letter, LetterType, Section, Urgency } from "./types";

export const CHECK_LABELS: Record<CheckId, string> = {
  cited: "Every sentence comes from the note",
  coverage: "Every fact from the note is in the letter",
  numbers: "Every number matches its fact",
  sides: "Left and right match the note",
  medicines: "Medicines and doses match the note",
  allergies: "Allergies match the note",
  question: "The question for the specialist",
  urgency: "Urgency matches the note",
  negatives: "Pertinent negatives kept",
  added: "No interpretation the note does not make",
  checklist: "Specialty checklist",
};

export function allSentences(sections: Section[]) {
  return sections.flatMap((s) => s.sentences.map((x) => ({ ...x, section: s.key })));
}

type Input = { letterType: LetterType; specialty: string; sections: Section[]; dropped: Letter["dropped"]; age: number | null; visitDate?: string };

export function runChecks(input: Input, facts: Fact[], note: string): { checks: CheckResult[]; issues: Issue[]; checklist: ChecklistItem[] } {
  const issues: Issue[] = [];
  const { letterType, sections } = input;
  const sentences = allSentences(sections);
  const byId = new Map(facts.map((f) => [f.id, f]));
  const textOf = (ids: string[]) => ids.map((id) => byId.get(id)).filter((f): f is Fact => Boolean(f)).map(factText).join(" ");
  const letterText = sentences.map((s) => s.text).join(" ");

  // coverage
  const cited = new Set(sentences.flatMap((s) => s.facts));
  for (const f of facts) {
    if (f.kind !== "urgency" && !cited.has(f.id)) issues.push({ check: "coverage", factId: f.id, text: `Left out: ${f.label} (${f.id}).` });
  }

  // numbers: each sentence against the facts it cites
  for (const s of sentences) {
    const allowed = allowedNumbers(textOf(s.facts));
    if (input.age !== null) allowed.add(String(input.age));
    for (const n of numbersIn(s.text)) {
      if (!allowed.has(n) && !allowed.has(String(Number(n)))) issues.push({ check: "numbers", sentenceId: s.id, text: `"${n}" is not in the facts this sentence cites (${s.facts.join(", ")}): "${s.text}"` });
    }
  }
  for (const f of facts.filter((x) => x.kind === "result")) {
    const said = sentences.filter((x) => x.facts.includes(f.id)).map((x) => x.text).join(" ");
    if (!said) continue;
    // A result from the visit itself may say "today" instead of the date.
    const date = f.date && f.date !== input.visitDate ? f.date : "";
    for (const n of keyNumbers(`${f.value ?? ""} ${date}`)) {
      if (!hasNumber(said, n)) issues.push({ check: "numbers", factId: f.id, text: `"${n}" from ${f.id} (${f.label}) is missing from the letter.` });
    }
  }

  // sides
  for (const s of sentences) {
    const source = textOf(s.facts).toLowerCase();
    for (const side of new Set(s.text.toLowerCase().match(/\b(left|right)\b/g) ?? [])) {
      if (!new RegExp(`\\b${side}\\b|\\b${side === "left" ? "lt" : "rt"}\\b`).test(source)) issues.push({ check: "sides", sentenceId: s.id, text: `"${side}" is not in the facts this sentence cites: "${s.text}"` });
    }
  }

  // medicines
  const meds = facts.filter((f) => f.kind === "medicine");
  for (const m of meds) {
    const about = sentences.filter((s) => s.facts.includes(m.id));
    if (!about.length) continue; // reported by coverage
    const text = normalizeForMatch(about.map((s) => s.text).join(" "));
    const name = (m.name ?? "").toLowerCase().split(/[\s/(]+/)[0];
    if (name && !text.includes(normalizeForMatch(name))) issues.push({ check: "medicines", factId: m.id, text: `The sentence about ${m.name} does not name it.` });
    const doseNumbers = numbersIn(m.dose ?? "");
    if (m.action !== "stop" && doseNumbers.length && !doseNumbers.every((n) => numbersIn(text).includes(n))) {
      issues.push({ check: "medicines", factId: m.id, text: `The dose of ${m.name} (${m.dose}) is missing or different.` });
    }
    if (m.action && m.action !== "current" && !ACTION_WORDS[m.action].test(text)) {
      issues.push({ check: "medicines", factId: m.id, text: `Say plainly that ${m.name} was ${{ start: "started", stop: "stopped", change: "changed" }[m.action]}.` });
    }
  }
  for (const s of sentences) {
    const lower = s.text.toLowerCase();
    const source = textOf(s.facts).toLowerCase();
    for (const drug of DRUGS) {
      if (new RegExp(`\\b${drug}\\b`).test(lower) && !source.includes(drug)) issues.push({ check: "medicines", sentenceId: s.id, text: `"${drug}" is not in the facts this sentence cites: "${s.text}"` });
    }
  }

  // allergies
  const allergies = facts.filter((f) => f.kind === "allergy");
  const nkda = allergies.some((a) => a.name === "NKDA");
  for (const a of allergies.filter((x) => x.name !== "NKDA")) {
    const said = normalizeForMatch(sentences.filter((s) => s.facts.includes(a.id)).map((s) => s.text).join(" "));
    const first = normalizeForMatch((a.name ?? "").split(/\s+/)[0]);
    if (said && first && !said.includes(first)) issues.push({ check: "allergies", factId: a.id, text: `The sentence about the ${a.name} allergy does not name it.` });
  }
  const allergyNames = allergies.map((a) => (a.name ?? "").toLowerCase());
  for (const s of sentences) {
    const lower = s.text.toLowerCase();
    if (/\b(no known (drug )?allergies|nkda|no allergies)\b/.test(lower) && !nkda) issues.push({ check: "allergies", sentenceId: s.id, text: `The letter says there are no known allergies, but the facts do not: "${s.text}"` });
    if (s.section !== "allergies" && !/\ballerg/.test(lower)) continue;
    for (const allergen of ALLERGENS) {
      if (!new RegExp(`\\b${allergen}`).test(lower) || allergyNames.some((n) => n.includes(allergen))) continue;
      // "Denies latex allergy" is a pertinent negative, not an allergy.
      if (new RegExp(`\\b(no|not|denies|denied|negative for|without)\\b[^.;]{0,30}\\b${allergen}`).test(lower)) continue;
      issues.push({ check: "allergies", sentenceId: s.id, text: `"${allergen}" is not an allergy in the facts: "${s.text}"` });
    }
  }

  // question
  const question = facts.find((f) => f.kind === "question");
  if (letterType === "referral") {
    if (!question) {
      issues.push({ check: "question", noRewrite: true, text: "The note does not state a question for the specialist. Add one by editing the letter, or the specialist has to guess why you are sending the patient." });
    } else {
      const asked = sections.find((s) => s.key === "question")?.sentences.filter((x) => x.facts.includes(question.id)) ?? [];
      if (!asked.length) issues.push({ check: "question", factId: question.id, text: `Put the question (${question.id}) in the "Question for you" section.` });
      else if (!asked.some((x) => x.text.includes("?"))) issues.push({ check: "question", factId: question.id, text: "Write the question for the specialist as a direct question that ends with a question mark." });
    }
  } else if (!facts.some((f) => f.kind === "assessment")) {
    issues.push({ check: "question", noRewrite: true, text: "The note has no assessment, so the letter does not answer the question you were asked." });
  }

  // urgency
  const urgency = facts.find((f) => f.kind === "urgency");
  for (const s of sentences) {
    const source = textOf(s.facts).toLowerCase();
    for (const [re, level] of URGENCY_WORDS) {
      const hit = s.text.match(re);
      if (!hit || source.includes(hit[0].toLowerCase())) continue;
      if (!urgency || urgency.level !== level) {
        issues.push({ check: "urgency", sentenceId: s.id, text: `"${hit[0]}" does not match the urgency in the note (${urgency?.level ?? "not stated"}). Leave timing to the urgency line: "${s.text}"` });
      }
    }
  }

  // negatives
  for (const f of facts.filter((x) => x.kind === "negative")) {
    const about = sentences.filter((s) => s.facts.includes(f.id));
    if (about.length && !about.some((s) => NEGATION.test(s.text))) issues.push({ check: "negatives", factId: f.id, text: `Keep the negative: ${f.label} (${f.id}). The letter states it without "no", "denies" or "normal".` });
  }

  // added interpretation
  for (const s of sentences) {
    const hit = s.text.match(INTERPRETATION);
    if (hit && !textOf(s.facts).toLowerCase().includes(hit[0].toLowerCase())) issues.push({ check: "added", sentenceId: s.id, text: `"${hit[0]}" adds an interpretation the facts do not state. State the fact only: "${s.text}"` });
  }

  // checklist
  const checklist = runChecklist(letterType, input.specialty, facts, sections, note);
  for (const c of checklist.filter((x) => x.status === "missing" && !x.factIds.length)) {
    issues.push({ check: "checklist", noRewrite: true, text: `${c.item}: the note mentions it, but it was not pulled out as a fact. Add it by editing the letter if it matters.` });
  }
  for (const u of undocumentedPatterns(letterType, input.specialty, checklist)) {
    const hit = u.patterns.map((re) => letterText.match(re)).find(Boolean);
    if (hit) issues.push({ check: "checklist", text: `The letter mentions "${hit[0]}" (${u.item}), but the note does not document it. Remove it.` });
  }

  const checks: CheckResult[] = (Object.keys(CHECK_LABELS) as CheckId[]).map((id) => {
    const mine = issues.filter((i) => i.check === id);
    let detail: string;
    if (id === "cited") detail = input.dropped.length ? `${input.dropped.length} sentence${input.dropped.length === 1 ? "" : "s"} removed: no fact from the note` : `${sentences.length} sentences, each tied to a fact`;
    else if (id === "coverage") detail = mine.length ? `${mine.length} left out` : `${facts.filter((f) => f.kind !== "urgency").length} facts, all included`;
    else if (id === "urgency") detail = mine.length ? `${mine.length} to fix` : `Note says: ${urgency?.label ?? "not stated"}`;
    else if (id === "question") detail = mine.length ? mine[0].noRewrite ? "Not in the note" : "To fix" : letterType === "referral" ? "Asked" : "Answered in the assessment";
    else if (id === "checklist") {
      const nd = checklist.filter((c) => c.status === "not_documented").length;
      detail = mine.length ? `${mine.length} to look at` : checklist.length ? `${checklist.length - nd} of ${checklist.length} documented${nd ? `, ${nd} printed as "Not documented"` : ""}` : "No checklist for this specialty";
    } else detail = mine.length ? `${mine.length} to fix` : "Passed";
    return { id, label: id === "question" && letterType === "consult" ? "The question asked is answered" : CHECK_LABELS[id], pass: id === "cited" ? true : mine.length === 0, detail };
  });
  return { checks, issues, checklist };
}

export { blockingIssues, rewritableIssues } from "./issues";

function factText(f: Fact): string {
  return [f.label, f.quote, f.value, f.when, f.date, f.dose, f.previousDose, f.frequency, f.reaction, f.name].filter(Boolean).join(" ");
}

// ---------- Numbers ----------

/** "8.9", "1,000", "1/2" and "8,9" come out as "8.9", "1000", "1/2", "8.9". */
export function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)*(?:\/\d+)?/g) ?? []).map((n) => (/^\d{1,3}(,\d{3})+$/.test(n) ? n.replace(/,/g, "") : n.replace(",", ".")));
}

const WORD_NUMBERS: Record<string, string> = {
  once: "1", one: "1", daily: "1", qd: "1", nightly: "1", qhs: "1",
  twice: "2", two: "2", bid: "2", three: "3", tid: "3", four: "4", qid: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", twelve: "12",
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Every number in the text, plus the parts of its dates and numbers implied by words like BID. */
export function allowedNumbers(text: string): Set<string> {
  const set = new Set<string>(numbersIn(text));
  for (const n of [...set]) {
    set.add(String(Number(n.split("/")[0])));
    for (const part of n.split("/")) set.add(String(Number(part)));
  }
  for (const m of text.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)) [m[1], String(+m[2]), String(+m[3])].forEach((x) => set.add(x));
  for (const m of text.matchAll(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/g)) {
    set.add(String(+m[1]));
    set.add(String(+m[2]));
    if (m[3]) set.add(m[3].length === 2 ? `20${m[3]}` : m[3]);
  }
  const lower = text.toLowerCase();
  for (const [w, n] of Object.entries(WORD_NUMBERS)) if (new RegExp(`\\b${w}\\b`).test(lower)) set.add(n);
  // a month name plus a year lets the letter write the same date as digits
  for (const [i, m] of MONTHS.entries()) if (new RegExp(`\\b${m}`).test(lower)) set.add(String(i + 1));
  return set;
}

/** Numbers that must reach the letter: the value, and the day and year of a date. */
export function keyNumbers(text: string): string[] {
  const out: string[] = [];
  const rest = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_m, y, _mo, d) => (out.push(String(+y), String(+d)), " "));
  out.push(...numbersIn(rest));
  return [...new Set(out)];
}

/** True when the text states the number (a date like 11/02/2026 states 2 and 2026). */
export function hasNumber(text: string, n: string): boolean {
  if (numbersIn(text).includes(n)) return true;
  const parts = (text.match(/\d+(?:\.\d+)?/g) ?? []).map((x) => String(Number(x)));
  return parts.includes(String(Number(n)));
}

// ---------- Word lists ----------

const ACTION_WORDS: Record<"start" | "stop" | "change", RegExp> = {
  start: /\b(start|started|starting|began|begun|new|newly|initiat\w*|add|added|commenced)\b/,
  stop: /\b(stop|stopped|stopping|discontinu\w*|held|hold|holding|ceased?|no longer)\b/,
  change: /\b(increas\w*|decreas\w*|reduc\w*|chang\w*|adjust\w*|titrat\w*|rais\w*|lower\w*|switch\w*|from .{1,30} to)\b/,
};

const ALLERGENS = ["penicillin", "amoxicillin", "cephalosporin", "cephalexin", "sulfa", "sulfonamide", "latex", "codeine", "morphine", "iodine", "contrast", "shellfish", "peanut", "egg", "aspirin", "nsaid", "ibuprofen", "lisinopril", "ace inhibitor", "statin", "tape", "adhesive", "nickel", "bee"];

const INTERPRETATION = /\b(indicat\w*|suggest\w*|consistent with|concerning for|which means|due to|therefore|thus|confirm\w*|so (she|he|they|the patient) (does |do )?(need|needs|has|have|is|should))\b/i;

const NEGATION = /\b(no|not|denies|denied|negative|normal|without|absent|none|unremarkable|nor|never|free of)\b/i;

const URGENCY_WORDS: Array<[RegExp, Urgency]> = [
  [/\b(routine|routinely|non-?urgent|at your (earliest )?convenience|when convenient|no rush)\b/i, "routine"],
  [/\b(urgent|urgently|(?<!as )soon|promptly|expedited?)\b/i, "urgent"],
  [/\b(as soon as possible|asap|within (24|48) hours)\b/i, "asap"],
  [/\b(stat|emergent|emergently|immediately|same[- ]day)\b/i, "stat"],
];
