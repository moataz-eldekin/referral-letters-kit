import path from "node:path";

/** Local JSON store for accounts, visits and API call logs (gitignored). */
export const DATA_DIR = path.join(process.cwd(), "data");

/** Sample visit notes shipped with the kit. */
export const TEST_DATA_DIR = path.join(process.cwd(), "test-data");

/** Text to JSON accepts up to 50,000 characters per request. */
export const MAX_NOTE_CHARS = 30_000;

/** The letterhead (fixed app text). */
export const CLINIC_FILE = path.join(process.cwd(), "config", "clinic.json");

export type SullyConfig = {
  accountId: string;
  apiKey: string;
  baseUrl: string;
  demo: boolean;
};

/** Reads Sully settings from .env.local. Without an API key the app runs in demo mode. */
export function getSullyConfig(): SullyConfig {
  const apiKey = (process.env.SULLY_API_KEY ?? "").trim();
  const accountId = (process.env.SULLY_ACCOUNT_ID ?? "").trim();
  const baseUrl = ((process.env.SULLY_API_BASE_URL ?? "").trim() || "https://api.sully.ai").replace(/\/+$/, "");
  return { accountId, apiKey, baseUrl, demo: apiKey === "" };
}

export function isDemoMode(): boolean {
  return getSullyConfig().demo;
}

/** Public FHIR R4 test server. Only synthetic sample visits are sent to it. */
export function getFhirTestServer(): string {
  return ((process.env.FHIR_TEST_SERVER ?? "").trim() || "https://hapi.fhir.org/baseR4").replace(/\/+$/, "");
}
