# Convocab

**Turn the Mandarin you hear into vocabulary you can use.**

Convocab helps you learn Mandarin through YouTube captions and your own recordings. Follow a transcript, translate unfamiliar expressions in context, and save vocabulary to review through flashcards and personalized lessons.

## Features

- Import existing Chinese YouTube captions or transcribe an uploaded recording.
- Follow synchronized transcripts with pinyin, Traditional/Simplified switching, and precise playback controls.
- Translate selected words or sentences, then save, edit, organize, and export word banks.
- Review flashcards and generate reusable lessons from 5–10 saved expressions.
- Personalize themes and learning goals, with account preferences synced across devices.

![Convocab's Learn screen in the default Studio Red theme](docs/images/learn.png)

## Usage limits

External-service allowances are **shared across all users**. Recording transcription uses finite [AssemblyAI trial credits](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free), which do not reset daily. [Gemini](https://ai.google.dev/gemini-api/docs/rate-limits) has model-dependent request/token quotas, with daily request limits resetting at midnight Pacific; [Supadata](https://supadata.ai/pricing) caption fallback uses a monthly credit allowance. Features may become unavailable when these limits are reached. Additional per-user and guest limits apply.

YouTube caption imports use **no AssemblyAI credits**. Reopening saved transcripts and lessons does not repeat AI generation. You can still review saved vocabulary and edit translations manually when AI allowances run out. See the [development guide](docs/development.md) for detailed limits.

## Tech stack

| Technology | Purpose |
| --- | --- |
| Next.js, React, TypeScript, Node.js | Frontend and server API routes |
| Tailwind CSS, Radix UI, Lucide React | Styling, interface components, and icons |
| Clerk | Sign-up, sign-in, sessions, and account management |
| MongoDB Atlas | Vocabulary, transcripts, lessons, preferences, and usage counters |
| Vercel Blob | Private storage for uploaded recordings |
| AssemblyAI API | Mandarin audio transcription with timestamps |
| Google Gemini API | Contextual translation, pinyin, usage labels, and lesson generation |
| `youtube-transcript` + optional Supadata API | Existing YouTube captions, with automatic fallback |
| YouTube IFrame Player API and oEmbed | Embedded playback and video titles |
| OpenCC and `pinyin-pro` | Script conversion and baseline pinyin without AI requests |
| Web Audio API, Canvas, Web Speech API | Waveform timeline and browser pronunciation |
| Vercel, GitHub, Vercel Cron | Hosting, deployment, and expired guest-data cleanup |
| Zod, Vitest, Playwright, Prettier | Validation, testing, and formatting |

## Run locally

Install **Node.js 22 or newer**, then run these commands **inside the project directory containing `package.json`**:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose **Start learning → Continue without an account**, then **Help → Explore sample** to try the app without service credentials. Demo vocabulary stays in your browser.

To enable sign-in, imports, and AI features, copy [`.env.example`](.env.example) to `.env.local` and configure the relevant services. Keep `.env.local` private; it is excluded from Git. On Windows PowerShell, use `npm.cmd` if `npm` is blocked by execution policy.

See the **[deployment guide](docs/deployment.md)** for Vercel setup, environment variables, and service configuration. The [development guide](docs/development.md) covers local tunnels, detailed limits, testing, and troubleshooting.

## Social conversations

Open `/learn` and choose **Social** in the sidebar. The local demo includes two sample contacts and a received word: save it to your bank, choose **Share a word**, and send it with a message. Demo conversations stay in this browser under `convocab-social-demo-v1:<identity>`; sample contacts do not generate replies. Saved words use the existing demo library.

With Clerk and MongoDB configured, Social uses authenticated accounts. Choose **New chat**, enter an existing account’s username (optionally prefixed with @) or full verified email address, and select **Start chat**. Username lookup uses the Clerk account username, not the display name; accounts without usernames can be found by verified email. Exact matching connects both accounts, including learners who have never opened Social. Adding the same person again reopens the existing chat. Lookups are limited to 30 per account per day. Conversations refresh every five seconds while Social is open and show the latest 300 messages across the account. Only conversation participants can read messages or save shared words; sending a word verifies its ownership. Shared snapshots contain only the word, pronunciation, and meaning, never source recordings or transcript context. Saves deduplicate within the selected bank.

`socialProfiles` stores display names and contacts (legacy internal codes are retained for database compatibility); `socialMessages` stores participant-scoped messages. The initial version does not include attachments, push notifications, read receipts, blocking/reporting, or older-message pagination. Email addresses are used for exact server-side lookup and are not returned in chat responses.

To force a local demo when credentials are configured, run in PowerShell: `$env:LOCAL_PREVIEW='true'; npm run dev` (stop an existing dev server first). No additional service is required for the demo. The development-only `/preview/social` page starts empty; use **New chat** with `@mei` or `mei@example.com` to try the flow without contacting real accounts.
