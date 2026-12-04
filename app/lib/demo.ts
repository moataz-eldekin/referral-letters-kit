/**
 * Demo mode (no Sully keys): nothing is sent.
 * Sample visits replay a recorded live run. Anything else gets facts = none and
 * a letter built from the facts by plain templates, in the same shape.
 */
import { SECTIONS } from "./sections";
import type { Fact, LetterType, SectionKey } from "./types";

type Raw = { sections: Array<{ key: SectionKey; sentences: Array<{ text: string; facts: string[] }> }> };

const cap = (t: string) => `${t[0]?.toUpperCase() ?? ""}${t.slice(1)}`;

function sentence(f: Fact): string {
  switch (f.kind) {
    case "question":
      return `${cap(f.label.replace(/[.?]+$/, ""))}?`;
    case "medicine":
      return f.action === "stop" ? `${cap(f.name ?? "")} was stopped.` : `${cap(f.label)}.`;
    case "allergy":
      return f.name === "NKDA" ? "No known drug allergies." : `Allergy: ${f.label}.`;
    default:
      return `${cap(f.label)}.`;
  }
}

/** A letter built from the facts by templates: a stand-in until keys are added. */
export function templateLetter(facts: Fact[], letterType: LetterType): Raw {
  return {
    sections: SECTIONS[letterType].map((s) => ({
      key: s.key,
      sentences: facts.filter((f) => s.kinds.includes(f.kind)).map((f) => ({ text: sentence(f), facts: [f.id] })),
    })),
  };
}
