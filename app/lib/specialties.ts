/**
 * Specialty checklists from config/specialties.json.
 *
 * Plain code decides each item: documented when a fact from the note matches
 * (a word pattern for referral letters, a fact kind for consult letters).
 * An item the note never mentions is printed as "Not documented". It is never
 * filled in, and the checks flag a letter that mentions it anyway.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { INJECTION } from "./extract";
import type { ChecklistItem, Fact, FactKind, LetterType, MedAction, PlanOwner, Section } from "./types";

type RawItem = { item: string; patterns?: string[]; kinds?: FactKind[]; owners?: PlanOwner[]; actions?: MedAction[] };
type RawConfig = {
  specialties: Record<string, { label: string; checklist: RawItem[] }>;
  consult: { checklist: RawItem[] };
};

export const SPECIALTIES_FILE = path.join(process.cwd(), "config", "specialties.json");

function load(): RawConfig {
  try {
    return JSON.parse(readFileSync(SPECIALTIES_FILE, "utf8")) as RawConfig;
  } catch {
    return { specialties: {}, consult: { checklist: [] } };
  }
}

export type SpecialtyOption = { key: string; label: string };

export function listSpecialties(): SpecialtyOption[] {
  return Object.entries(load().specialties).map(([key, v]) => ({ key, label: v.label }));
}

export function specialtyLabel(key: string): string {
  return load().specialties[key]?.label ?? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function isSpecialty(key: string): boolean {
  return Boolean(load().specialties[key]);
}

function checklistFor(letterType: LetterType, specialty: string): RawItem[] {
  const cfg = load();
  return letterType === "consult" ? cfg.consult.checklist : (cfg.specialties[specialty]?.checklist ?? []);
}

function patterns(item: RawItem): RegExp[] {
  return (item.patterns ?? []).flatMap((p) => {
    try {
      return [new RegExp(p, "i")];
    } catch {
      return [];
    }
  });
}

function factText(f: Fact): string {
  return `${f.label} ${f.quote ?? ""}`;
}

function matches(item: RawItem, f: Fact): boolean {
  if (item.kinds?.length) {
    if (!item.kinds.includes(f.kind)) return false;
    if (item.owners?.length && !(f.owner && item.owners.includes(f.owner))) return false;
    if (item.actions?.length && !(f.action && item.actions.includes(f.action))) return false;
    return true;
  }
  if (f.kind === "urgency") return false;
  return patterns(item).some((re) => re.test(factText(f)));
}

/** Where each checklist item stands, given the facts, the letter and the note. */
export function runChecklist(letterType: LetterType, specialty: string, facts: Fact[], sections: Section[], note: string): ChecklistItem[] {
  const cited = new Set(sections.flatMap((s) => s.sentences.flatMap((x) => x.facts)));
  // Lines that try to instruct an AI are not part of the note.
  const clean = note.split("\n").filter((line) => !INJECTION.test(line)).join("\n");
  return checklistFor(letterType, specialty).map((item) => {
    const hits = facts.filter((f) => matches(item, f));
    const inNote = hits.length > 0 || (!item.kinds?.length && patterns(item).some((re) => re.test(clean)));
    const status: ChecklistItem["status"] = hits.some((f) => cited.has(f.id)) ? "in_letter" : inNote ? "missing" : "not_documented";
    return { item: item.item, status, factIds: hits.map((f) => f.id) };
  });
}

/** The word patterns of the items the note does not document, to catch a letter that mentions them anyway. */
export function undocumentedPatterns(letterType: LetterType, specialty: string, checklist: ChecklistItem[]): Array<{ item: string; patterns: RegExp[] }> {
  const raw = checklistFor(letterType, specialty);
  return checklist
    .filter((c) => c.status === "not_documented")
    .map((c) => ({ item: c.item, patterns: patterns(raw.find((r) => r.item === c.item) ?? { item: c.item }) }))
    .filter((x) => x.patterns.length);
}
