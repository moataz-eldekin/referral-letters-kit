/**
 * Step 6: build what goes to the EHR, in plain code. No model is involved.
 *
 * A FHIR R4 transaction Bundle:
 *   - Patient, and Practitioner for the author and the recipient (test stand-ins,
 *     so the bundle can be sent to a test server; on a real EHR use the IDs from
 *     your SMART on FHIR launch)
 *   - ServiceRequest for a referral (category "Patient referral", priority from the
 *     note's urgency, the question in `note`), pointing to the letter
 *   - DocumentReference holding the approved letter as text/plain, typed with LOINC
 *     57133-1 (Referral note) or 11488-4 (Consult note)
 *
 * The shape follows the HL7 BSeR idea (a ServiceRequest plus supporting documents),
 * kept small on purpose.
 */
import { createHash } from "node:crypto";
import { getClinic } from "./clinic";
import { letterPlainText } from "./sections";
import { specialtyLabel } from "./specialties";
import type { Fact, Visit } from "./types";

export type FhirResource = { resourceType: string; [key: string]: unknown };
export type BundleEntry = { fullUrl: string; resource: FhirResource; request: { method: "POST"; url: string; ifNoneExist?: string } };
export type FhirBundle = { resourceType: "Bundle"; type: "transaction"; entry: BundleEntry[] };

const SYSTEM = "urn:sully-build-kit:referral-letters";
const LOINC = "http://loinc.org";
const SNOMED = "http://snomed.info/sct";
const DOC_TYPES = { referral: ["57133-1", "Referral note"], consult: ["11488-4", "Consult note"] } as const;

const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const uuid = (s: string) => {
  const h = createHash("sha256").update(s).digest("hex");
  return `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

function humanName(full: string) {
  const clean = full.replace(/^(dr\.?|doctor)\s+/i, "").replace(/,.*$/, "").trim();
  const parts = clean.split(/\s+/);
  return [{ text: full.trim(), family: parts.length > 1 ? parts[parts.length - 1] : clean, given: parts.length > 1 ? parts.slice(0, -1) : undefined }];
}

function entry(fullUrl: string, resource: FhirResource): BundleEntry {
  return { fullUrl, resource, request: { method: "POST", url: resource.resourceType } };
}

/** Builds the bundle from the approved letter. Throws if there is no letter. */
export function buildBundle(visit: Visit): FhirBundle {
  const letter = visit.draft.result;
  if (!letter) throw new Error("Write the letter first.");
  const facts = visit.facts?.facts ?? [];
  const label = specialtyLabel(letter.specialty);
  const text = letterPlainText(visit, letter, getClinic(), label);
  const key = `${visit.id}`;

  const patientUrl = uuid(`patient:${key}`);
  const authorUrl = uuid(`author:${visit.provider.id}`);
  const recipientUrl = uuid(`recipient:${letter.recipient.name}`);
  const docUrl = uuid(`doc:${key}:${hash(text)}`);
  const srUrl = uuid(`sr:${key}`);

  const patient: FhirResource = {
    resourceType: "Patient",
    identifier: [{ system: `${SYSTEM}:patient`, value: hash(`${visit.id}:${visit.patient.name}`) }],
    name: humanName(visit.patient.name),
    ...(visit.patient.sex && ["female", "male", "other"].includes(visit.patient.sex) ? { gender: visit.patient.sex } : {}),
    ...(visit.patient.dob ? { birthDate: visit.patient.dob } : {}),
  };
  const author: FhirResource = {
    resourceType: "Practitioner",
    // The kit's own identifier comes first: the send matches on it. A shared test NPI can exist many times on a public server.
    identifier: [{ system: `${SYSTEM}:practitioner`, value: hash(visit.provider.id) }, ...(visit.provider.npi ? [{ system: "http://hl7.org/fhir/sid/us-npi", value: visit.provider.npi }] : [])],
    name: humanName(visit.provider.name),
  };
  const recipient: FhirResource = {
    resourceType: "Practitioner",
    identifier: [{ system: `${SYSTEM}:practitioner`, value: hash(`recipient:${letter.recipient.name}`) }],
    name: humanName(letter.recipient.name || "Unknown recipient"),
  };
  const [docCode, docDisplay] = DOC_TYPES[letter.letterType];
  const document: FhirResource = {
    resourceType: "DocumentReference",
    identifier: [{ system: `${SYSTEM}:document`, value: hash(`${visit.id}:${text}`) }],
    status: "current",
    docStatus: "final",
    type: { coding: [{ system: LOINC, code: docCode, display: docDisplay }], text: docDisplay },
    subject: { reference: patientUrl },
    date: visit.approved?.at ?? new Date().toISOString(),
    author: [{ reference: authorUrl }],
    authenticator: visit.approved ? { reference: authorUrl } : undefined,
    description: `${docDisplay} to ${letter.recipient.name} (${label})`,
    content: [{ attachment: { contentType: "text/plain; charset=utf-8", language: "en-US", data: Buffer.from(text, "utf8").toString("base64"), title: `${docDisplay}: ${visit.patient.name}` } }],
  };

  const entries = [entry(patientUrl, patient), entry(authorUrl, author), entry(recipientUrl, recipient), entry(docUrl, document)];

  if (letter.letterType === "referral") {
    const pick = (kind: Fact["kind"]) => facts.filter((f) => f.kind === kind);
    const question = pick("question")[0];
    const reasons = [...pick("reason"), ...pick("assessment")];
    const serviceRequest: FhirResource = {
      resourceType: "ServiceRequest",
      identifier: [{ system: `${SYSTEM}:referral`, value: hash(`${visit.id}:referral`) }],
      status: "active",
      intent: "order",
      category: [{ coding: [{ system: SNOMED, code: "3457005", display: "Patient referral" }] }],
      code: { text: `Referral to ${label.toLowerCase()}` },
      priority: letter.urgency?.level ?? "routine",
      subject: { reference: patientUrl },
      authoredOn: visit.visitDate,
      requester: { reference: authorUrl },
      performer: [{ reference: recipientUrl, display: letter.recipient.name }],
      performerType: { text: label },
      reasonCode: reasons.map((f) => ({ text: f.label })),
      supportingInfo: [{ reference: docUrl, display: docDisplay }],
      ...(question ? { note: [{ text: `Question for the specialist: ${question.label.replace(/[.?\s]+$/, "")}?` }] } : {}),
    };
    entries.push(entry(srUrl, serviceRequest));
    document.context = { related: [{ reference: srUrl }] };
  }
  return { resourceType: "Bundle", type: "transaction", entry: entries };
}
