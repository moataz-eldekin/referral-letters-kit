# Referral Letters app

The Next.js app for the [Referral Letters Kit](../README.md).

## Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. Without a Sully key the app runs in **demo mode**: the 8 sample visits replay a recorded live run, and no Sully request is sent.

| Variable | What it does |
|---|---|
| `SULLY_ACCOUNT_ID`, `SULLY_API_KEY` | Your Sully API credentials from [dashboard.api.sully.ai](https://dashboard.api.sully.ai). Leave the key empty for demo mode. |
| `SULLY_API_BASE_URL` | `https://api.sully.ai` |
| `SESSION_SECRET` | Signs the staff session cookie. Use `openssl rand -hex 32`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The admin account created on first run. |
| `FHIR_TEST_SERVER` | Optional. The public FHIR R4 server approved sample letters are sent to. Default `https://hapi.fhir.org/baseR4`. |

The letterhead (clinic name, address, phone and fax) is in [`config/clinic.json`](config/clinic.json). The specialty checklists are in [`config/specialties.json`](config/specialties.json).

## Logins

| Role | Default login | Can do |
|---|---|---|
| Admin | `admin@example.com` / `change-me` | Manage provider accounts, view every letter (read only) |
| Provider | `dr.rivera@example.com` / `change-me` | Add visits, write, edit and approve letters, print them, send samples to the test server |

Change both passwords before anyone else can reach the app.

## Where things are

| Path | What it is |
|---|---|
| `lib/extract.ts` | Step 2: the Text to JSON schema and the numbered, checked facts |
| `lib/letter.ts` | Step 3: the M1 system prompt, the request and the sentence validation |
| `lib/checks.ts` | Step 4: the plain-code checks (coverage, numbers, sides, medicines, allergies, question, urgency, negatives, added conclusions) |
| `lib/specialties.ts`, `config/specialties.json` | The specialty checklists and "Not documented" |
| `lib/sections.ts` | Letter sections, greeting, urgency line, signature and the plain-text letter |
| `lib/pipeline.ts` | The run: facts, write, check, one rewrite, save |
| `lib/fhir.ts`, `lib/send.ts` | Step 6: the FHIR bundle and the send to the test server |
| `lib/demo.ts`, `lib/samples.ts` | Demo mode and the sample visits |
| `app/(staff)/visits/[id]` | Review screen; `app/(letter)/letter/[id]` is the printable letter |
| `test-data/visits/` | 8 synthetic visit notes with what each letter must and must not say |
| `scripts/eval.py` | The live eval (needs keys and a running app) |
| `docs-sully/` | The Sully docs pages this app was built from |

## Eval

```bash
npm run dev                      # in one terminal, with your keys in .env.local
python3 scripts/eval.py          # all 8 visits; --only 01,05 for some; --record-demo to save demo runs
```

It needs Python 3 with `certifi` (`pip install certifi`). Results go to `eval/RESULTS.md`.
