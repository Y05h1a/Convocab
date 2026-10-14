# Convocab MVP architecture

## One application

Next.js App Router and TypeScript handle the interface and backend endpoints. Deploy on Vercel. MongoDB Atlas stores app data, Clerk owns authentication, and private Vercel Blob stores recordings. The UI uses Tailwind, Lucide, and local shadcn-style primitives with a Radix dialog. AssemblyAI provides asynchronous transcription; Gemini provides contextual meaning. There is no separate Express server, custom worker service, or microservice deployment.

## Authorization and persistence

Clerk initializes request context in `src/proxy.ts`. Every application endpoint resolves identity server-side and scopes MongoDB operations to the owner. Browser mutations validate Origin against `APP_URL`. API reads are dynamic. Credentials and service keys stay server-side.

- `banks`: owner and name, unique per user/name.
- `words`: owner, bank, selection, pronunciation, meaning, source sentence snapshot, lesson ID, and timestamp. Equivalent saves are deduplicated by a compound index.
- `lessons`: owner, immutable private upload path, provider job ID, state, duration, transcript segments, and submission/poll timestamps.
- `reviews`: owner-scoped UUID, word ID, self-reported result, timestamp. Insert-only upserts make retries idempotent.
- `usage`: daily owner/action counters, with TTL expiration. Fixed pilot limits, not a billing ledger.

`GET /api/library` loads bank/word/review data and recent lesson metadata. Transcript segments are excluded from lists and fetched separately with `GET /api/lessons/:id`. Word saves verify bank ownership and ensure the selection and timestamp match the source. Deleting a source retains saved text snapshots; deleting a word does not rewrite review history.

## Audio job lifecycle

1. `POST /api/lessons` validates metadata, consent and quota, and reserves a unique upload path.
2. `/api/upload` authorizes a short-lived Blob token scoped to that user's waiting lesson. The browser transfers bytes directly to private storage.
3. `POST /api/lessons/:id/start` verifies size and decoded duration. A compare-and-set transition claims submission once.
4. The provider receives a two-hour, recording-scoped media URL. The media route verifies its signature or the signed-in owner, gets the Blob URL from the stored path, and streams audio with range support. Arbitrary URLs are never fetched from user input.
5. AssemblyAI processes independently. `POST /api/lessons/:id/refresh` reconciles state while the UI is open; MongoDB limits polling across tabs. Provider timestamps are grouped into readable phrases, script is normalized with OpenCC, and Pinyin is generated.
6. A timeout with uncertain acceptance becomes `submission_unknown`; it is never silently retried. A stale `submitting` record is also marked unknown on refresh after two minutes. See README for reconciliation.

States: `uploading → submitting → processing → ready`, with `failed` for known transcription failure and `submission_unknown` for ambiguous acceptance. Closing the tab does not cancel provider processing. A page revisit resumes reconciliation.

## Demo isolation

An incomplete auth/database setup exposes a labeled local demo with an authored text-only sample. Browser data uses the `convocab-demo-v2` key. Cloud routes fail closed rather than assigning a shared anonymous database identity. Demo data is not silently imported into signed-in accounts. Manual meanings remain usable when translation is unconfigured.

## Operational follow-up

Verify real provider credentials, deployment networking, private streaming and range behavior, latency, and Mandarin quality before claiming production readiness. Add pagination, scheduled retention cleanup, account-wide deletion, stronger observability, and resumable review sessions before expanding beyond the pilot. Introduce a durable workflow runner only when processing grows beyond the hosted transcription job API.
