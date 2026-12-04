/**
 * Sample visits in test-data/visits/<slug>/:
 *   visit.json         patient, visit date, setting, letter type, specialty, recipient
 *   note.md            the synthetic visit note
 *   expected.json      what the eval checks (must say, must not say)
 *   demo-results.json  a recorded live run, replayed in demo mode and when the live cap is used up
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { TEST_DATA_DIR } from "./config";
import type { Fact, LetterType, Recipient } from "./types";

export type SampleVisit = {
  slug: string;
  title: string;
  blurb: string;
  order: number;
  patient: { name: string; dob?: string; sex?: string };
  visitDate: string;
  setting: string;
  letterType: LetterType;
  specialty: string;
  recipient: Recipient;
};

export type DemoResults = {
  /** The facts a live run pulled out of the note (ids already assigned). */
  facts: Fact[];
  /** A live run's letter, {sections: [{key, sentences: [{text, facts}]}]}, keyed by "<letterType>-<specialty>". */
  letters: Record<string, unknown>;
};

const DIR = path.join(TEST_DATA_DIR, "visits");
const SAFE = /^[a-z0-9-]+$/;

export async function listSamples(): Promise<SampleVisit[]> {
  let slugs: string[] = [];
  try {
    slugs = await fs.readdir(DIR);
  } catch {
    return [];
  }
  const out: SampleVisit[] = [];
  for (const slug of slugs.filter((s) => SAFE.test(s))) {
    try {
      const v = JSON.parse(await fs.readFile(path.join(DIR, slug, "visit.json"), "utf8"));
      out.push({ ...v, slug });
    } catch {
      // not a sample folder
    }
  }
  return out.sort((a, b) => a.order - b.order);
}

export async function loadSample(slug: string): Promise<{ visit: SampleVisit; note: string } | undefined> {
  if (!SAFE.test(slug)) return undefined;
  try {
    const visit = { ...JSON.parse(await fs.readFile(path.join(DIR, slug, "visit.json"), "utf8")), slug } as SampleVisit;
    const note = await fs.readFile(path.join(DIR, slug, "note.md"), "utf8");
    return { visit, note: note.trim() };
  } catch {
    return undefined;
  }
}

export async function demoResults(slug: string | undefined): Promise<DemoResults | undefined> {
  if (!slug || !SAFE.test(slug)) return undefined;
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, slug, "demo-results.json"), "utf8")) as DemoResults;
  } catch {
    return undefined;
  }
}

export function letterKey(letterType: LetterType, specialty: string): string {
  return `${letterType}-${specialty}`;
}
