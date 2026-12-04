/**
 * Sends the approved referral bundle to a public FHIR test server (HAPI FHIR R4 by default)
 * as one transaction, so you can see real resource IDs come back.
 *
 * Only synthetic sample visits are sent. A note you pasted could hold real patient
 * data, and a public test server is open to everyone.
 */
import { randomUUID } from "node:crypto";
import { getFhirTestServer } from "./config";
import type { FhirBundle } from "./fhir";
import type { ApiCall, SendResult } from "./types";

export async function sendBundle(original: FhirBundle): Promise<{ result: SendResult; call: ApiCall }> {
  const server = getFhirTestServer();
  // Conditional create: a resource already on the server (same identifier) is reused, not created twice.
  const bundle: FhirBundle = {
    ...original,
    entry: original.entry.map((e) => {
      const id = e.resource.identifier as { system: string; value: string } | Array<{ system: string; value: string }> | undefined;
      const first = Array.isArray(id) ? id[0] : id;
      return first ? { ...e, request: { ...e.request, ifNoneExist: `identifier=${first.system}|${first.value}` } } : e;
    }),
  };
  const started = Date.now();
  const at = new Date().toISOString();
  const call: ApiCall = {
    id: randomUUID(),
    label: "Send the referral to the FHIR test server",
    method: "POST",
    path: server,
    service: "fhir",
    requestHeaders: { "Content-Type": "application/fhir+json" },
    requestBody: JSON.stringify(bundle, null, 2).slice(0, 2_000),
    status: null,
    ok: false,
    latencyMs: 0,
    curl: `curl "${server}" \\\n  --header "Content-Type: application/fhir+json" \\\n  --data @bundle.json`,
    demo: false,
    note: "Public HAPI FHIR test server. Free, no key. Anyone can read what is sent, so only synthetic samples go here.",
    at,
  };
  try {
    const res = await fetch(server, {
      method: "POST",
      headers: { "Content-Type": "application/fhir+json", Accept: "application/fhir+json" },
      body: JSON.stringify(bundle),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
    const text = await res.text();
    call.status = res.status;
    call.ok = res.ok;
    call.latencyMs = Date.now() - started;
    call.responsePreview = text.slice(0, 2_000);
    let parsed: { entry?: Array<{ response?: { status?: string; location?: string } }>; issue?: Array<{ diagnostics?: string }> } | undefined;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
    if (!res.ok) {
      const error = parsed?.issue?.map((i) => i.diagnostics).filter(Boolean).join("; ") || `HTTP ${res.status}`;
      call.error = error;
      return { result: { server, at, ok: false, created: [], error }, call };
    }
    const created = (parsed?.entry ?? []).map((e) => {
      const location = e.response?.location ?? "";
      const [resourceType = "", id = ""] = location.split("/");
      const url = id ? `${server}/${resourceType}/${id}` : "";
      return { resourceType, id, url, status: e.response?.status ?? "" };
    });
    return { result: { server, at, ok: true, created }, call };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    call.latencyMs = Date.now() - started;
    call.error = error;
    return { result: { server, at, ok: false, created: [], error }, call };
  }
}
