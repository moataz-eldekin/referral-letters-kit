// Shared types used by the server and the browser.

export type Credential = "MD" | "DO" | "NP" | "PA";

export type Role = "admin" | "provider";

export type ProviderProfile = {
  credentials: Credential;
  specialty: string;
  npi?: string;
};

/** A logged-in account as the app sees it (never includes the password hash). */
export type User = {
  id: string;
  role: Role;
  email: string;
  name: string;
  createdAt: string;
} & Partial<ProviderProfile>;

/** A provider account: a user with a clinical profile. */
export type Provider = User & ProviderProfile & { role: "provider" };

/** What is saved in data/accounts.json. */
export type StoredAccount = User & { passwordHash: string };

/** A friendly error that is safe to show in the UI. */
export type AppError = {
  title: string;
  message: string;
  status?: number | null;
  code?: string;
  requestId?: string;
};

/** One request made to Sully, recorded for the developer panel. */
export type ApiCall = {
  id: string;
  label: string;
  method: string;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody?: string; // truncated for display
  status: number | null;
  ok: boolean;
  latencyMs: number;
  requestId?: string;
  responsePreview?: string;
  error?: string;
  curl: string;
  demo: boolean;
  note?: string;
  /** "fhir" for the public FHIR test server; Sully calls leave it empty. */
  service?: "fhir";
  usage?: { promptTokens: number; completionTokens: number };
  at: string;
};

// ---------- What Text to JSON pulls out of the visit note ----------

/** Fact kinds and the id prefix the letter cites them by ("M2" = second medicine). */
export type FactKind = "reason" | "question" | "urgency" | "history" | "assessment" | "result" | "negative" | "tried" | "medicine" | "allergy" | "plan" | "follow_up";
export const FACT_PREFIX: Record<FactKind, string> = {
  reason: "V",
  question: "Q",
  urgency: "U",
  history: "H",
  assessment: "A",
  result: "L",
  negative: "N",
  tried: "T",
  medicine: "M",
  allergy: "Y",
  plan: "P",
  follow_up: "F",
};

export type MedAction = "current" | "start" | "stop" | "change";
/** FHIR request priority: routine, urgent, asap (sooner than urgent), stat (emergency). */
export type Urgency = "routine" | "urgent" | "asap" | "stat";
export type PlanOwner = "specialist" | "referring" | "patient";

/** One fact from the note. `quote` is copied from the note and checked by the server. */
export type Fact = {
  id: string; // V1, Q1, M2, ...
  kind: FactKind;
  /** Short label shown in chips and checks, e.g. "TSH 6.8 mIU/L (2026-11-02)". */
  label: string;
  quote: string | null;
  /** True when the quote was found word for word in the note. */
  found: boolean;
  // medicine
  name?: string;
  dose?: string | null;
  frequency?: string | null;
  action?: MedAction;
  previousDose?: string | null;
  // result
  value?: string | null;
  date?: string | null; // YYYY-MM-DD when the note gives a full date
  // allergy
  reaction?: string | null;
  // urgency
  level?: Urgency;
  // plan
  owner?: PlanOwner;
  when?: string | null;
};

export type VisitFacts = { facts: Fact[]; requestId?: string; textHash: string; at: string };

// ---------- The letter M1 writes ----------

/** A referral to a specialist, or a consult letter back to the doctor who referred. */
export type LetterType = "referral" | "consult";

export type SectionKey = "reason" | "question" | "history" | "findings" | "assessment" | "tried" | "recommendations" | "medicines" | "allergies" | "plan";

export type Sentence = {
  id: string; // s1, s2, ...
  text: string;
  facts: string[]; // fact ids it states
  edited?: boolean; // changed by the clinician
};
export type Section = { key: SectionKey; sentences: Sentence[] };

export type CheckId = "cited" | "coverage" | "numbers" | "sides" | "medicines" | "allergies" | "question" | "urgency" | "negatives" | "added" | "checklist";
export type Issue = {
  check: CheckId;
  text: string; // what is wrong, in plain words
  sentenceId?: string;
  factId?: string;
  /** True when a rewrite cannot fix it (the note itself lacks something). The clinician still has to read it. */
  noRewrite?: boolean;
};
export type CheckResult = {
  id: CheckId;
  label: string;
  pass: boolean;
  detail: string;
};

/** One item on the specialty checklist (config/specialties.json). */
export type ChecklistItem = {
  item: string;
  /** in_letter: stated in the letter. missing: in the note but not in the letter. not_documented: not in the note at all. */
  status: "in_letter" | "missing" | "not_documented";
  factIds: string[];
};

export type Recipient = { name: string; practice?: string };

export type Letter = {
  letterType: LetterType;
  specialty: string;
  recipient: Recipient;
  sections: Section[];
  /** Sentences M1 wrote that cite no fact from the note. Not shown in the letter. */
  dropped: Array<{ text: string; why: string }>;
  checks: CheckResult[];
  issues: Issue[];
  checklist: ChecklistItem[];
  /** From the urgency fact, written by the app (never the model). */
  urgency: { level: Urgency; text: string; factId: string } | null;
  /** 1 = first try passed, 2 = passed after the one rewrite, or still has issues after it. */
  attempts: number;
};

export type Step<T> = {
  status: "idle" | "running" | "done" | "error";
  startedAt?: string;
  finishedAt?: string;
  progress?: string;
  result?: T;
  error?: AppError;
};

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

/** What came back from the FHIR test server. */
export type SendResult = {
  server: string;
  at: string;
  ok: boolean;
  created: Array<{ resourceType: string; id: string; url: string; status: string }>;
  error?: string;
};

// ---------- Visits ----------

export type Visit = {
  id: string;
  createdAt: string;
  updatedAt: string;
  demo: boolean;
  provider: Pick<Provider, "id" | "name" | "credentials" | "specialty" | "npi">;
  patient: { name: string; dob?: string; sex?: string };
  visitDate: string; // YYYY-MM-DD
  setting: string; // "Clinic visit", "Telehealth visit", ...
  /** What to write, for which specialty, to whom. */
  letterType: LetterType;
  specialty: string;
  recipient: Recipient;
  note: string;
  sample?: string;
  facts?: VisitFacts;
  draft: Step<Letter>;
  approved?: { by: string; at: string; acknowledgedIssues: number };
  sent?: SendResult;
  calls: ApiCall[];
};
