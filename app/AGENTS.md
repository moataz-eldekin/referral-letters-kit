# Notes for coding agents

- Read `../README.md` and `README.md` first. The Sully docs this app follows are in `docs-sully/`.
- Every Sully request is billable. Never retry one automatically, and keep the Text to JSON facts cached by the note hash (`lib/pipeline.ts`).
- M1 only ever sees the numbered facts, never the raw note. Keep it that way: it is what keeps instructions inside a note away from the model.
- Only approved synthetic sample visits may be sent to the public FHIR test server. Keep that guard in `app/api/visits/[id]/send/route.ts`.
- `.env.local` and `data/` hold keys, accounts and visits. Never commit them.
- In development, Next.js may keep running old lib code inside `after()`. Restart the dev server after editing `lib/` before re-testing a run.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
