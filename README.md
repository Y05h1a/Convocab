# Convocab

A Mandarin listening MVP built with **Next.js, TypeScript, MongoDB Atlas, and Vercel**. Upload audio, follow a timed Traditional Chinese transcript with Pinyin, select unfamiliar language, save it to a personal bank, and practice with flashcards.

## Start locally

Use Node.js 22 or newer:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. No credentials are needed for the **labeled local demo**. Explore the tea-shop sample, save phrases, create word banks, and practice. Data is saved in this browser, not a shared database. The sample is text-only; it does not pretend to have recorded audio. Its full-line translations are authored fixtures. Device pronunciation requires an installed Mandarin voice.

Copy `.env.example` to `.env.local` to enable cloud features. Never commit real credentials. Demo and signed-in libraries remain separate; demo words are not silently imported into an account.

## Service setup

### MongoDB Atlas

Create a cluster and a database user with read/write access to the `convocab` database. Set `MONGODB_URI` and `MONGODB_DB=convocab`. Encode reserved password characters in the connection string. Configure Atlas network access for your development machine and deployment egress; use restricted addresses or fixed egress where available. Database access is server-only, with owner-scoped queries and a cached pool of up to five connections per server instance. Indexes are created on first connection.

### Clerk

Create a Clerk application and enable email sign-in and Google if desired. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, and configure the intended development/production domains. Clerk handles credentials and sessions; MongoDB stores app data. Cloud persistence requires both Clerk keys and MongoDB. An incomplete configuration leaves the UI in demo mode and cloud APIs refuse access.

### Private Vercel Blob

Create a **private** Blob store attached to the project. Set `BLOB_READ_WRITE_TOKEN`. Uploads go directly from the browser to private storage using short-lived, path-scoped authorization. Audio bytes do not pass through a Next.js upload request body.

Limits: **30 minutes, 50 MB, MP3/WAV/M4A**. Uncompressed audio may reach the size cap before 30 minutes. The server verifies stored size and parses audio metadata independently of browser checks. A waiting lesson can be resumed if its upload completed, or deleted and uploaded again if the upload failed.

### AssemblyAI transcription

Set `ASSEMBLYAI_API_KEY`. The asynchronous adapter uses Mandarin (`zh`) with `speech_models: [universal-2]`. Override `ASSEMBLYAI_SPEECH_MODEL` only with a model supporting Mandarin on your account. Set `APP_URL` to your public HTTPS origin. Set `MEDIA_SIGNING_SECRET` to a random secret of at least 32 characters:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The provider retrieves audio through an expiring, recording-scoped URL. The app validates this token, then streams from private Blob; normal playback instead requires the owner's session. Blob credentials never go to the browser or speech provider. Do not log or share signed media URLs.

**Local transcription requires a public HTTPS tunnel.** Set `APP_URL` to the tunnel origin and open the app through that same origin. Configure Clerk and `VERCEL_BLOB_CALLBACK_URL` for it. A provider cannot fetch `localhost`. In Vercel, deployment protection must permit provider access to `/api/media/`; the application still verifies its scoped token. An accessible production domain is simplest.

The provider processes jobs independently of Vercel. Opening a processing lesson polls every ten seconds, with server-side throttling across tabs. Closing the page does not cancel transcription; returning resumes status reconciliation. No custom worker or transcription webhook is required.

An ambiguous submission enters `submission_unknown` instead of automatically creating another paid job. Reconcile it in the provider dashboard. If accepted, update that owned lesson with its `providerId`, `status: processing`, and `lastPoll` set to an old BSON date. If never accepted, reset to `uploading`. Do not blindly resubmit.

### Gemini contextual meanings

Set `GEMINI_API_KEY` and `GEMINI_MODEL` to a currently available model supporting JSON structured output. Confirm availability of the example model in your account. The server sends the selected text and its sentence, asks for the selection's contextual English meaning and Pinyin, and validates the response. Output is editable before saving. Without this service, users can enter meanings themselves.

OpenCC converts displayed transcripts to Traditional Chinese and `pinyin-pro` supplies initial pronunciation. Real Mandarin accuracy and polyphonic readings need evaluation; machine outputs are not guaranteed correct.

## Deploy to Vercel

1. Import this repository as a Next.js project. Use Node.js 22 or newer, `npm run build`, and default Next.js output settings.
2. Configure all environment variables, the private Blob store, Clerk's production domain, Atlas network access, and the final HTTPS `APP_URL`.
3. Deploy and test a short recording before a 30-minute file: upload, provider audio retrieval, completion, playback seeking, lookup, save, reload, review, and deletion.
4. Test with a second account to confirm isolation. Configure provider spending limits and monitor usage. Prefer nearby application/database regions.

Account creation, paid service provisioning, and deployment are not performed by the code change.

## Verification

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests target the credential-free demo. They start a local server if needed. To use an installed Edge browser, set `PLAYWRIGHT_CHANNEL=msedge`. Unit/API tests cover timing gaps and seeking, audio boundaries, text export escaping, signed-token attacks, script conversion, account isolation, cross-origin requests, and idempotent review retries. Live vendor credentials, real speech quality, deployment networking, and private streaming must also be checked in the configured environment.

## Delivered MVP

- Responsive listening workspace, native audio controls, speed control, timed phrase highlighting, timestamp seeking, and follow-mode override.
- Select text within one transcript line or use an accessible whole-line lookup button. Stable lookup dialog with editable Pinyin and meaning.
- Persistent named word banks, duplicate-safe saves, search, deletion, and UTF-8 text export.
- Configurable flashcards, reveal-before-score, saved answer attempts, session summaries, and retry of missed cards.
- User-owned recordings and vocabulary. Recording deletion removes Blob media and requests removal of the speech-provider transcript; saved text remains.
- Daily pilot caps per user: ten upload reservations, 150 lookups, 300 saves, and 30 bank requests. Retries and reservations count toward caps. These are fixed guardrails, not payment entitlements.

## Deliberate limits

YouTube, live microphone input, Zhuyin, AI conversations, spaced repetition, import, and billing are deferred. The waveform artwork is decorative, not a measured audio signal. Highlighting uses phrase timestamps, not guessed word boundaries. Lists currently load 50 lessons, 1,000 words, and 2,000 review attempts; add pagination before exceeding pilot sizes. Completed answers persist, but a full page reload does not resume an unfinished flashcard deck.

Audio currently stays until explicitly deleted. The earlier PRD's automatic 30-day retention is not implemented. Before public release, add scheduled cleanup and account-wide deletion, validate provider retention settings, run real Mandarin evaluations, and audit accessibility. Service quotas do not replace provider spending caps.

## Layout

`src/app` contains pages, styles, and API handlers. `src/components` contains the workspace and reusable UI primitives. `src/lib` contains validation, MongoDB access, media signing, and provider adapters. `tests` contains behavior/API tests and browser workflows. `legacy` preserves the original vanilla-JS prototype. The planning PRD remains in `output/pdf`.

References: [Next.js](https://nextjs.org/docs/app), [MongoDB integration](https://vercel.com/marketplace/mongodbatlas/atlas), [Clerk](https://clerk.com/docs/nextjs/getting-started/quickstart), [direct uploads](https://vercel.com/docs/vercel-blob/client-upload), [private storage](https://vercel.com/docs/vercel-blob/private-storage), [AssemblyAI languages](https://www.assemblyai.com/docs/pre-recorded-audio/supported-languages), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output).
