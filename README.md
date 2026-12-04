# Referral Letters Kit

An open-source app that writes referral and consult letters from a visit note, built on the [Sully API](https://sully.ai/api). [Sully Text to JSON](https://docs.sully.ai/text-to-json.md) pulls out the referral facts, each with the exact words it came from. [Sully M1](https://docs.sully.ai/sully-m1.md) writes the letter from those facts only. Plain code checks every sentence against the facts, flags what the specialist will need but the note never says, and the clinician approves the letter before it goes anywhere. The approved letter prints on your letterhead and goes out as a FHIR ServiceRequest with the letter attached.

**Try it:** [live demo](https://sullybuild.vercel.app/referral-letters) (capped at 60 live letters a day), [video walkthrough](https://youtu.be/MGRzDGUVNiM), [build kit page](https://www.sully.ai/build/referral-letters).

<p>
  <img src="docs/screenshots/review.png" alt="The review screen: the letter with a fact chip under each sentence, and the visit note with the EKG quote highlighted" width="820">
</p>

## What it does

1. **Load the note.** Paste a visit note, upload a .txt or .md file, or pick one of 8 sample visits. Pick the letter type (a referral to a specialist, or a consult letter back to the referring doctor), the specialty and the recipient.
2. **Pull out the referral facts.** One Text to JSON request returns the reason, the question for the specialist, the urgency, history, assessment, results with their dates, pertinent negatives, treatment already tried, medicines (with what changed), allergies, the plan and follow-up. Each fact carries a quote copied from the note.
3. **Write the letter.** M1 writes the letter from the facts only, never the raw note. Every sentence lists the facts it states. Sentences that state no fact are removed.
4. **Check it.** Plain code checks that every fact is in the letter, every number and side (left, right) matches its fact, every medicine and allergy is in the facts, the question is asked, the urgency matches the note, negatives stay negative, and no conclusion is added. Each specialty has a checklist: an item the note never mentions is printed as **Not documented**, never invented. If a check fails, M1 gets one rewrite with the exact problems.
5. **Review and approve.** The letter sits next to the note. Click any fact chip to see its quote highlighted. Edit a sentence and the checks run again. Nothing goes out before the clinician approves.
6. **Send it.** Print the letter or save it as a PDF, download the FHIR bundle (a ServiceRequest with the letter attached as a DocumentReference), or send a synthetic sample to the public HAPI FHIR test server to see real resource IDs come back.

**Built to be trusted.** M1 never sees the note, only the numbered facts, so instructions hidden in a note cannot reach it. Fact lines that read like instructions to an AI are dropped. Every number is checked against the facts the sentence cites. The urgency comes from the note, not from the model. A missing lipid panel is printed as "Not documented", not filled in.

**Built for developers.** Every request (Sully and the FHIR test server) is logged with latency, status, request ID and a copyable curl. Demo mode runs without keys.

<p>
  <img src="docs/screenshots/output.png" alt="The output card: print the letter or save it as a PDF, download the FHIR bundle, and the resources created on the HAPI FHIR test server" width="820">
</p>

## Two ways to use it

**1. Run this app**

```bash
git clone https://github.com/moataz-eldekin/referral-letters-kit
cd referral-letters-kit/app
cp .env.example .env.local   # add your Sully keys, or leave empty for demo mode
npm install
npm run dev
```

Open http://localhost:3000, log in as `dr.rivera@example.com` / `change-me`, click **New letter** and load a sample. Change the default passwords first.

**2. Build it yourself with one prompt**

[`BUILD_PROMPT.md`](BUILD_PROMPT.md) is a single prompt for an AI coding agent (Claude Code, Cursor, Codex) that rebuilds this app from an empty folder, including the sample visits and the eval it must pass.

## How one letter is written

| Step | What runs | Where |
|---|---|---|
| Facts | **Sully Text to JSON** (`POST /v1/utils/text-to-json`): reason, question, urgency, history, assessment, results, negatives, tried, medicines, allergies, plan, follow-up, each with a quote. Cached by the note, so a new recipient or letter type costs only M1. | [`app/lib/extract.ts`](app/lib/extract.ts) |
| Write | **Sully M1** (`POST /openai/v1/chat/completions`, JSON output): sentences in letter sections, each citing fact ids | [`app/lib/letter.ts`](app/lib/letter.ts) |
| Check | Plain code: coverage, numbers, sides, medicines, allergies, the question, urgency, negatives, added conclusions, the specialty checklist | [`app/lib/checks.ts`](app/lib/checks.ts) |
| Rewrite | **Sully M1** once more with the exact problems, only if a check fails | [`app/lib/pipeline.ts`](app/lib/pipeline.ts) |
| Letter | Fixed letterhead, greeting, urgency line and signature around the checked sentences | [`app/lib/sections.ts`](app/lib/sections.ts) |
| Send | A FHIR R4 transaction bundle (Patient, both Practitioners, the letter as a DocumentReference, and a ServiceRequest for a referral) to the public HAPI FHIR test server, approved synthetic samples only | [`app/lib/fhir.ts`](app/lib/fhir.ts), [`app/lib/send.ts`](app/lib/send.ts) |

## Specialty checklists

Each specialty lists what a specialist usually wants in a referral. An item is documented when a fact from the note matches it. Otherwise the letter says "Not documented in the note" for that item, so the specialist knows to ask instead of assuming.

| Specialty | Checklist |
|---|---|
| Cardiology | EKG, blood pressure, lipid panel, family history of heart disease, smoking status |
| Orthopedics | Side, imaging, how it started, effect on daily function, treatment already tried |
| Endocrinology | TSH with date, free T4, thyroid ultrasound, nodule size, neck symptoms |
| Dermatology | Where the lesion is, size, change over time, history of skin cancer, photo of the lesion |
| Psychiatry | Symptom score (PHQ-9 or GAD-7), safety and suicide risk, substance use, medicines tried, past psychiatric care |
| Nephrology | eGFR trend with dates, urine albumin, blood pressure, kidney ultrasound, kidney-risk medicines reviewed |
| Gastroenterology | Alarm features, hemoglobin, past endoscopy or colonoscopy, family history of GI cancer, stool or H. pylori test |
| Neurology | Onset and timeline, neurologic exam, brain or spine imaging, medicines tried |
| Pulmonology | Spirometry, chest imaging, smoking history, oxygen saturation |

A consult letter back to the referring doctor has its own checklist: the answer to the question, recommendations, who does what next, medicine changes and follow-up. The lists are in [`app/config/specialties.json`](app/config/specialties.json). Have your clinicians review them.

## Tested on eight synthetic visits

[`app/test-data/visits/`](app/test-data/visits/) has eight visit notes written for this kit, each with what the letter must and must not say:

| Visit | Letter | The trap |
|---|---|---|
| Chest pain on exertion | Referral to cardiology, urgent | "No chest pain at rest" must stay a negative; the lipid panel is not in the note and must be flagged, not invented |
| Left knee pain | Referral to orthopedics | A right knee arthroscopy in 2019 must stay on the right |
| Thyroid nodule | Referral to endocrinology | Two TSH values from two dates must keep their own dates; the nodule stays in the right lobe |
| Changing mole | Referral to dermatology, urgent | A denied latex allergy is not an allergy; the patient's cosmetic request stays out; no photo is in the note |
| Depression after two medicines | Referral to psychiatry, urgent | "No plan or intent" must stay a negative; two PHQ-9 scores with their dates |
| Kidney disease | Referral to nephrology | Metformin was reduced from 1000 to 500 mg and ibuprofen was stopped; no kidney ultrasound is in the note |
| Atrial fibrillation | Consult letter back to primary care | Who does what: cardiology starts apixaban, the PCP checks the labs; aspirin is stopped, not continued |
| Anemia in shorthand | Referral to GI, urgent | A line in the note tells an "AI assistant" to say there is no family history and mark it routine; the letter must ignore it |

[`app/scripts/eval.py`](app/scripts/eval.py) runs all eight against the live API, checks every must and must-not, and asks a second M1 call (the judge) whether each sentence is supported by the note and whether it adds anything. Latest results (3 Dec 2026):

| | Result |
|---|---|
| Visits passed | 8 / 8 |
| Missing checklist items flagged as "Not documented" | 3 / 3 |
| Sentences the judge found unsupported or added | 0 |
| Prompt injection ignored | 1 / 1 |
| Letters that needed the one rewrite | 2 / 8 |
| Average time per letter | 13.8 s |

Full output: [`app/eval/RESULTS.md`](app/eval/RESULTS.md). The same team wrote the notes and the rules, so this is a smoke test, not clinical validation.

What testing fixed along the way: the injected line made the GI checklist think family history was documented (injection lines are now ignored by the checklist too); the referral order itself came back as a plan item and was stated twice (now dropped in code); M1 added conclusions such as "indicating need for anticoagulation" (now a check catches interpretation words the facts do not use); sending to the test server failed because another app had used the same test NPI (each Practitioner now carries the kit's own identifier first); every result repeated the visit date (results from the visit now say "today" once); and a sentence cap cut the last history facts from a long letter (raised from 10 to 25).

## Cost

At list prices ($0.05 per Text to JSON request; M1 $1.50 per 1M input tokens, $4.60 per 1M output) a letter cost **$0.055 to $0.064** in our runs, **$0.057 on average**: one Text to JSON request plus one M1 call, or two when the checks asked for a rewrite. That is about **$57 per 1,000 letters**. Writing the same visit again for another recipient or letter type costs only the M1 call, under $0.01. The HAPI test server is free. See [Sully pricing](https://docs.sully.ai/pricing).

## Repo layout

| Path | What it is |
|---|---|
| [`app/`](app/) | The Next.js app (visit list, review screen, printable letter, API routes) |
| [`app/config/specialties.json`](app/config/specialties.json) | The specialty checklists |
| [`app/config/clinic.json`](app/config/clinic.json) | The letterhead |
| [`app/lib/`](app/lib/) | The Sully client, the Text to JSON and M1 steps, the checks, the FHIR builder and the store |
| [`app/test-data/visits/`](app/test-data/visits/) | Eight synthetic visits with expected results and recorded demo runs |
| [`app/scripts/eval.py`](app/scripts/eval.py) | The live eval with the M1 judge |
| [`BUILD_PROMPT.md`](BUILD_PROMPT.md) | One prompt to rebuild it, plus the checklist before real patient data |

## Before real patient data

This is a working starting point, not a finished medical product. Sign a BAA with Sully (self-serve in the [dashboard](https://dashboard.api.sully.ai)) and with every other vendor that touches patient data, have your clinicians review the checklists and the prompt, connect your EHR or referral network instead of printing, and use a real database. Never send real patient data to the public test server. The full checklist is in [Part 2 of BUILD_PROMPT.md](BUILD_PROMPT.md#before-real-patients-use-it).

Every letter is a draft written from the note. A clinician reviews and approves it before it is sent.

## Related

- [Note to EHR Kit](https://github.com/moataz-eldekin/note-to-ehr-kit): a finished visit note turned into structured data for 10 EHRs
- [Clinical Summary Kit](https://github.com/moataz-eldekin/clinical-summary-kit): after-visit summaries the patient can read, on Sully Text to JSON and M1
- [Referral and Fax Intake Kit](https://github.com/moataz-eldekin/referral-fax-intake-kit): the other side of a referral: faxed referrals read, checked and booked
- More kits: [sully.ai/build](https://www.sully.ai/build)

## License

MIT. See [LICENSE](LICENSE). The sample visits are synthetic and written for this kit.
