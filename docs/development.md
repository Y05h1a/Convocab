# Convocab development and feature guide

Detailed implementation behavior, service setup, and local troubleshooting. Start with the [project overview](../README.md) or the [Vercel deployment guide](deployment.md) for the initial setup walkthrough.

## Start locally

Use Node.js 22 or newer:

```sh
npm ci
npm run dev
```

Open http://localhost:3000 for the introduction, then choose **Start learning → Continue without an account** to enter `/learn`. No credentials are needed for the sample demo: use **Help → Explore sample** to save phrases, create word banks, and practice. Demo vocabulary is saved in this browser. The sample is text-only; its full-line translations are authored fixtures. Device pronunciation requires an installed Mandarin voice.

With the cloud services and `CRON_SECRET` configured, guests can use the actual YouTube import, recording upload/transcription, and translation flows. Recordings are capped at 5 minutes / 10 MB. Imported media and transcripts are temporarily stored under a signed anonymous session, expire when that 24-hour session ends, and are removed by daily cleanup. Vocabulary remains browser-only. See [guest setup, limits, and retention](deployment.md#enable-real-guest-imports). Live providers still consume the operator's credits. Username/password registration is enabled in Clerk settings, not implemented as a separate credential store.

Copy `.env.example` to `.env.local` to enable cloud features. Never commit real credentials. Demo and signed-in libraries remain separate; demo words are not silently imported into an account.

## Service setup

### MongoDB Atlas

Create a cluster and a database user with read/write access to the `convocab` database. Set `MONGODB_URI` and `MONGODB_DB=convocab`. Encode reserved password characters in the connection string. Configure Atlas network access for your development machine and deployment egress; use restricted addresses or fixed egress where available. Database access is server-only, with owner-scoped queries and a cached pool of up to five connections per server instance. Indexes are created on first connection.

Atlas project and cluster display names are independent of the database name: a project named `Convocab` and a cluster named `Cluster0` are valid. Use the connection string Atlas supplies for that cluster. The database name in `MONGODB_DB` must match the database covered by the user's permissions (`convocab` in this setup). The `convocab_app` database user belongs only in the MongoDB connection string, not the application's sign-in form.

If local requests fail with `ECONNREFUSED` and `querySrv`, Node may be using a DNS resolver that cannot resolve Atlas records. After confirming this DNS issue, set `NODE_DNS_SERVERS=1.1.1.1,8.8.8.8` in `.env.local` and restart `npm run dev`. The startup hook applies the override to Node's `dns.resolve*` calls throughout this server process; it does not change operating-system or browser DNS settings. Leave it blank on Vercel or other environments where normal DNS works. This does not bypass Atlas authentication or its IP access list. See [Atlas connection troubleshooting](https://www.mongodb.com/docs/atlas/troubleshoot-connection/).

### Clerk

Create a Clerk application and enable email sign-in and Google if desired. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, and configure the intended development/production domains. Clerk handles credentials and sessions; MongoDB stores app data. Cloud persistence requires both Clerk keys and MongoDB. An incomplete configuration leaves the UI in demo mode and cloud APIs refuse access.

Create a separate app account through Clerk using your own email or Google account. App users do not need Atlas accounts or database credentials. The **Cloud workspace** label indicates that you are signed in and the cloud configuration is present; it does not confirm a successful database connection. Verify persistence by saving a sample phrase, refreshing the page, and checking that it remains in Word Banks.

### Private Vercel Blob

Create a **private** Blob store attached to the project. Set `BLOB_READ_WRITE_TOKEN`. Uploads go directly from the browser to private storage using short-lived, path-scoped authorization. Audio bytes do not pass through a Next.js upload request body.

Signed-in limits: **15 minutes, 50 MB, MP3/WAV/M4A**, two uploads/day. Guest limits remain five minutes / 10 MB, one upload/day. Uncompressed or high-bitrate audio may reach the size cap before the duration limit. The server verifies stored size and parses audio metadata independently of browser checks. A waiting lesson can be resumed if its upload completed, or deleted and uploaded again if the upload failed.

### AssemblyAI transcription

Set `ASSEMBLYAI_API_KEY`. The asynchronous adapter uses Mandarin (`zh`) with `speech_models: [universal-2]`. Override `ASSEMBLYAI_SPEECH_MODEL` only with a model supporting Mandarin on your account. Set `APP_URL` to your public HTTPS origin. Set `MEDIA_SIGNING_SECRET` to a random secret of at least 32 characters:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The provider retrieves audio through an expiring, recording-scoped URL. The app validates this token, then streams from private Blob; normal playback instead requires the owner's session. Blob credentials never go to the browser or speech provider. Do not log or share signed media URLs.

**Local transcription requires a public HTTPS tunnel.** Set `APP_URL` to the tunnel origin and open the app through that same origin. Configure Clerk and `VERCEL_BLOB_CALLBACK_URL` for it. A provider cannot fetch `localhost`. In Vercel, deployment protection must permit provider access to `/api/media/`; the application still verifies its scoped token. An accessible production domain is simplest.

The Next.js configuration allows the hostname from `APP_URL` for development assets and hot reload. After a tunnel URL changes, update `APP_URL` and `VERCEL_BLOB_CALLBACK_URL`, restart the development server, and open the new URL. A cloudflared error containing `malformed HTTP response "Unauthorized"` for `/_next/hmr` indicates a rejected development origin, not a MongoDB or AssemblyAI credential failure.

Restart a stopped Quick Tunnel with `cloudflared tunnel --url http://localhost:3000`. Each run gets a new `trycloudflare.com` hostname. Put that same HTTPS origin in both variables above, without a path such as `/api/upload`; Blob adds its callback path automatically. Keep both the Next.js and cloudflared terminals running. Existing recordings do not need to be uploaded again to use the visualizer.

The provider processes jobs independently of Vercel. Opening a processing lesson polls every ten seconds, with server-side throttling across tabs. Closing the page does not cancel transcription; returning resumes status reconciliation. No custom worker or transcription webhook is required.

An ambiguous submission enters `submission_unknown` instead of automatically creating another paid job. Reconcile it in the provider dashboard. If accepted, update that owned lesson with its `providerId`, `status: processing`, and `lastPoll` set to an old BSON date. If never accepted, reset to `uploading`. Do not blindly resubmit.

### Gemini contextual meanings

Set `GEMINI_API_KEY` and `GEMINI_MODEL` to a currently available model supporting JSON structured output. Confirm availability of the example model in your account. The server sends the selected text and its sentence, asks for the selection's contextual English meaning and Pinyin, and validates the response. Output is editable before saving. Without this service, users can enter meanings themselves.

OpenCC converts displayed transcripts to Traditional Chinese and `pinyin-pro` supplies initial pronunciation. Real Mandarin accuracy and polyphonic readings need evaluation; machine outputs are not guaranteed correct.

### Vocabulary lessons

Open **Lessons** in the sidebar or from the word-bank toolbar, then choose **Create a lesson**. Select **5–10 different saved words or phrases** using the search and bank filter, then choose **Next: lesson settings**. Add an optional learning situation (up to 240 characters), choose beginner/intermediate/advanced difficulty and casual/neutral/formal speech or **Match my vocabulary**, and optionally include short original transcript excerpts (up to 240 characters per entry). Saved meanings and register/domain labels also guide the scene. Difficulty changes the surrounding language, not the exact saved expressions. The existing `GEMINI_API_KEY` and `GEMINI_MODEL` are used; no new keys or services are required. Generation requires a signed-in cloud workspace. Duplicate Chinese expressions in the selection are rejected even if they come from different banks.

Each lesson includes a short Traditional Chinese scene, full-line pinyin and English translations, a vocabulary reference, and fill-in-the-blank exercises. Users can hide pinyin/translations, check answers, and practice again without another Gemini request. Practice answers are temporary and reset when leaving the lesson; the generated material is persistent.

Lessons are saved in MongoDB's **`customLessons`** collection under the authenticated Clerk owner. The saved snapshot contains the selected text, pronunciation, meanings, generated scene, and answers derived from that scene. Reopening a lesson on any device reads MongoDB only. Editing or deleting source words does not change an existing lesson. The saved list is paginated with **Load more lessons**, so older lessons remain accessible.

The server hashes the owner, sorted vocabulary snapshot (including usage labels and any included excerpts), and normalized lesson settings to reuse the same unchanged request, even if words are selected in a different order. Changing the vocabulary or settings produces a new lesson; moving an unchanged entry between banks does not. Settings are saved with the lesson and shown when reopening it. Older lessons remain readable from the saved list; the new generation format uses a separate cache version. Concurrent submissions share one database reservation. New generations are limited to **five attempts per user per Pacific day**, separate from translation limits; failed attempts count. Cached lessons and status checks do not consume generation quota. These app limits do not override Gemini's project limits.

Generation makes one Gemini request with a 45-second timeout and a 6,000-token maximum output budget. Structured results are checked for every selected entry and usable cloze text before saving. There are no automatic provider retries. Interrupted generations become explicitly retryable after two minutes; retrying may consume additional quota. If a request loses its connection, refresh the saved list before retrying. Saved lessons stay readable even if Gemini is unavailable or its key is removed. AI-generated language still needs accuracy review.

### Vocabulary usage labels

Open **Usage labels** in the translation or edit dialog. Choose multiple registers (**Casual**, **Neutral**, **Formal**) and domains (**Everyday conversation**, **Academic**, **Business**, **Travel**); clear all choices in a group for unknown. There is no region label. Gemini suggests labels in the existing translation request, with no separate classification call. Suggestions describe possible usage and can be corrected. Lookup output is capped at 1,200 tokens; labels and lesson context add tokens, while reopening a saved lesson makes no Gemini request.

Labels persist with the word in MongoDB for signed-in users, or in browser storage in demo mode. Signed-in word banks can automatically request missing labels within the daily allowance. Existing labels are preserved; labels can also be edited manually. Word banks display the labels and support register/domain filters (including unknown) and label search. Export follows the current filters; the existing four-column text export format is unchanged.

For existing saved entries, choose **Word banks → Suggest usage labels**. Choose 1–20 entries from the currently filtered list and click **Generate and save labels**. This explicitly sends their text, saved meaning, and up to 300 characters of original context to the existing Gemini integration in one request (45-second timeout, 3,000-token output cap). Missing register/domain groups are filled; existing labels and vocabulary fields are preserved. Entries edited during generation are skipped. Uncertain groups stay unlabeled and can be edited manually. The app allows 2 batches per user per Pacific day, with no automatic retries. Anonymous access and unowned IDs are rejected before any provider request.

**Everyday Mandarin** is automatically created or reused when a signed-in account loads its library. The lookup's selected bank is reconciled against those account banks so the demo bank ID cannot remain selected after cloud loading. Lookup opens in a nonmodal floating panel with editable pinyin above the Chinese text. Selecting a phrase pauses playback by default. Turn off **Pause playback when selecting text** under the audio or YouTube player to keep listening during lookup. The setting saves to your account. Selection stops transcript auto-follow so the text stays in view; use **Follow audio** to resume scrolling. Playback controls remain available while lookup is open. There is no backdrop or focus trap. Escape within the panel or its close button closes it. Navigation also dismisses lookup. On mobile the panel stays inside the viewport and scrolls internally.

### Workspace appearance

Use **Appearance → Themes** in the top bar to choose among 17 palettes: Studio Red, White, Black, Jade, Ocean, Plum, Ember, Lagoon, Sunflower, Rose, Terrace, Paper, Midnight, Cobalt, Aurora, Sienna, and Graphite. Studio Red is the default for new workspaces, with neutral reading surfaces, a dark sidebar, and bold red primary actions. Signed-in users retain their saved theme choices. Signed-out visits start in Studio Red, even if an older demo theme is stored; visitors can preview another theme until refreshing. White and Black use neutral grays with pure white/black page backgrounds. All presets emphasize primary actions with their own accent color and quieter reading surfaces; White and Black retain monochrome accents. Presets change container fills, backgrounds, text, and controls throughout the workspace. Filter by light or dark palettes. Signed-in users' choices are stored in MongoDB's `preferences` collection, keyed by their Clerk user ID, and restored when signing in on another device. Demo settings stay in the browser; demo theme previews reset to Studio Red on refresh.

Under **Appearance → Backdrop**, upload a JPG, PNG, or WebP image up to **4 MB**, at least **800 × 450 pixels**, at most **6000 pixels per side**, and at most **24 megapixels**. The server validates the actual image, strips metadata, and stores an optimized JPEG of at most 1 MB privately in the same MongoDB account document. It is served through an authenticated, non-cacheable endpoint; no additional Blob configuration is needed. Uploads are limited to 20 attempts per user per Pacific day. Replace or remove the backdrop anytime. Panels keep opaque fills for legibility. In demo mode the browser optimizes and stores the image locally, subject to browser storage capacity.

Learn emphasizes YouTube captions and **Review your own recording** with matching large import buttons and coordinated SVG illustrations. A compact lesson-creation prompt replaces the sample card; the text-only sample remains accessible through Help. The listening library uses a quieter surface in a searchable right-hand column on desktop, with wrapping titles and the current transcript highlighted; on narrower screens it stacks below the main content. Pages use direct headings: Learn, Word banks, Lessons, Flashcards, and My goals. The sidebar shows only the active goal and puts My goals below the encouragement card. The three-step guide sits below the brand text in the footer, which reaches the bottom of short desktop pages without covering content; mobile keeps it in normal document flow. Help contains user-facing availability information and instructions.

### Personal vocabulary goals

The first signed-in workspace visit without a saved goal or dismissed prompt asks how many words and phrases the user wants to save each day, week, or month. The confirmation adapts to the selected pace. Users can skip the prompt and use **My goals** in the sidebar (or mobile navigation) to set or edit it later. Goals sync through the same MongoDB account preferences; no extra service keys or manual collections are required.

The sidebar shows progress for the selected goal period and a button to cycle through encouraging messages. The My goals screen also shows progress on mobile. These are **saving goals, not mastery estimates**: counts include entries currently in the user's banks, by original save date. Editing or moving an entry does not count it again; deleting it reduces the total. Cloud totals cover all saved entries, independent of the library's display limit.

Calendar periods use the time zone detected when account preferences are first created and keep it consistent across devices. Weeks start Monday; months start on the 1st. Progress refreshes after library changes and once per minute while the page is visible. On another already-open device, reload to fetch updated preferences. Demo goals and progress remain local.

### YouTube captions (no AssemblyAI usage)

Click the title in the listening studio to rename an uploaded or imported transcript. Press Enter or click away to save; Escape cancels. Names are saved to your account and appear in the listening library. New YouTube imports without a custom title use `Youtube - [video title]`; if title metadata is unavailable, the video ID is used until you rename it.

Sign in and choose **Import YouTube video** on Learn. Paste a public YouTube video link and optionally give the lesson a title. Convocab first tries the pinned open-source `youtube-transcript` library. If it cannot retrieve usable Chinese captions, it tries Supadata when `SUPADATA_API_KEY` is set in `.env.local` (and in Vercel for deployment). Restart the development server after adding the key. Get a key from https://dash.supadata.ai; never put it in a `NEXT_PUBLIC_` variable. No Supadata key is required to try direct extraction.

The fallback always uses `mode=native` and timestamped output. It never generates a new transcript, downloads video/audio, or calls AssemblyAI. A Chinese caption track must exist; burned-in subtitles in the video image are insufficient. Gemini usage still applies to selection lookups. The iframe player's controls handle speed and playback; clicking a caption timestamp seeks the video.

To test Supadata directly, temporarily set `YOUTUBE_FORCE_SUPADATA=true` in `.env.local` alongside `SUPADATA_API_KEY`, then restart `npm.cmd run dev`. New imports skip the open-source extractor and use the same native Supadata retrieval as the fallback. Import a video you have not already saved: cached lessons still reuse their existing captions. Confirm `captionProvider: "supadata"` on the new document in MongoDB's `lessons` collection. Set `YOUTUBE_FORCE_SUPADATA=false` (or remove it) and restart to restore open-source-first retrieval. Forced imports use Supadata credits and surface its errors without retrying the open-source extractor.

Successful imports are stored as owned lessons in MongoDB. Reopening or re-importing the same video for the same account reuses that lesson without another provider request. Deleting and re-importing it requires another retrieval. Different users have separate lessons. Concurrent imports of the same user's video share a database reservation; interrupted imports can be retried after 90 seconds. Three new import attempts per user per Pacific day are allowed independently of audio uploads; failures count. Captions are bounded to 5,000 source cues, two hours of caption timestamps, and 100,000 characters. The library displays the caption span, which may be shorter than the video.

Supadata retrieval uses its own credits. Usually one fallback request is needed; if the preferred language falls back to a non-Chinese track and a Chinese variant is listed, a second native request selects that variant. Large native responses may require status polling. Limits and credits are shared across your provider account; the app's per-user cap is not an account-wide spending cap. The open-source extractor can break or be blocked by YouTube, especially on cloud hosting. If both options fail, the UI shows an error; previously imported lessons remain usable. Neither path guarantees that a video is embeddable, and a blocked player leaves captions accessible with an Open on YouTube link.

## Deploy to Vercel

Follow the [Vercel deployment guide](deployment.md) for the full environment-variable table, Clerk instance selection, private storage, network access, canonical domain, and tunnel replacement. Prefer nearby application/database regions. The application and provider accounts are configured separately; adding source code alone does not provision those services.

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

- Responsive listening workspace, native audio controls, YouTube embedding with caption import and optional Supadata fallback, speed control, timed phrase highlighting, timestamp seeking, and follow-mode override.
- Uploaded recordings have a full-duration amplitude waveform with timestamps, played-progress shading, and a playhead. Click or drag across it to seek; keyboard users can focus the timeline and use the arrow keys. The browser downloads and decodes the recording to prepare the waveform, so long recordings may take a moment and use media bandwidth. Playback remains available while it loads or if decoding fails. No extra service, API key, microphone access, or AI credits are needed. YouTube embeds and the text-only sample do not provide this timeline.
- Use the waveform's zoom buttons (up to 64×, depending on recording length) to inspect a smaller section with fractional timestamps. Move the **Visible section** slider or its arrow buttons to browse without seeking, use **Fit recording** to reset, or **Show playback position** to locate an off-screen playhead. Zoom keeps at least two seconds visible where possible and reuses the decoded waveform detail without another download. On the waveform, arrow keys seek by 0.01 seconds; Home/End seek to the visible edges and Page Up/Down move by one tenth of the visible section.
- Select up to 300 characters across consecutive transcript lines or use an accessible whole-line lookup button. Selections exclude Pinyin and timestamps, retain the first line's timestamp and combined source context, and can be translated and saved as one item. Nonmodal lookup panel with editable Pinyin and meaning.
- The compact lookup panel opens above the selected text when there is room, falls below when needed, and stays inside the viewport. Drag its header to keep a position across selections, closing/reopening, and page refreshes. The position is saved in this browser per account (with a separate demo position), rather than synced across devices. Choose **Near selection** to restore automatic placement. The Move lookup panel button supports arrow keys (Shift for larger steps) and Home to restore automatic placement. Resizing keeps the panel on screen without forgetting the preferred position. Desktop uses two columns; narrow screens stack the fields and scroll within the panel.
- Persistent named word banks, duplicate-safe saves, editing of saved Chinese text/Pinyin/English meanings, search, deletion, and UTF-8 text export. Use the pencil button and the editor's Word bank selector to move an entry to another existing bank. Edits and moves retain the original transcript context, timestamp, entry ID, and review history, and work even after the source recording is deleted. A destination entry with the same text and translation blocks the move without merging or deleting either entry.
- Configurable flashcards, reveal-before-score, saved answer attempts, session summaries, and retry of missed cards.
- User-owned recordings and vocabulary. Recording deletion removes Blob media and requests removal of the speech-provider transcript; saved text remains.
- Daily pilot caps per user: two upload reservations, 50 lookups, 300 saves, and 30 bank requests. Retries and reservations count toward caps. These are fixed guardrails, not payment entitlements.

## Deliberate limits

Live microphone input, Zhuyin, AI conversations, spaced repetition, vocabulary import, and billing are deferred. Only the text-only sample retains decorative waveform artwork; uploaded recordings use measured audio levels. Highlighting uses phrase timestamps, not guessed word boundaries. Lists currently load 50 lessons, 1,000 words, and 2,000 review attempts; add pagination before exceeding pilot sizes. Completed answers persist, but a full page reload does not resume an unfinished flashcard deck.

Audio currently stays until explicitly deleted. The earlier PRD's automatic 30-day retention is not implemented. Before public release, add scheduled cleanup and account-wide deletion, validate provider retention settings, run real Mandarin evaluations, and audit accessibility. Service quotas do not replace provider spending caps.

## Layout

`src/app` contains pages, styles, and API handlers. `src/components` contains the workspace and reusable UI primitives. `src/lib` contains validation, MongoDB access, media signing, and provider adapters. `tests` contains behavior/API tests and browser workflows. `legacy` preserves the original vanilla-JS prototype. The planning PRD remains in `output/pdf`.

References: [Next.js](https://nextjs.org/docs/app), [MongoDB integration](https://vercel.com/marketplace/mongodbatlas/atlas), [Clerk](https://clerk.com/docs/nextjs/getting-started/quickstart), [direct uploads](https://vercel.com/docs/vercel-blob/client-upload), [private storage](https://vercel.com/docs/vercel-blob/private-storage), [AssemblyAI languages](https://www.assemblyai.com/docs/pre-recorded-audio/supported-languages), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output).

## Public demo review

First-party analytics is available locally at `/analytics`, with consent-first browser IDs and separately counted unlinked page views. See [first-party-analytics.md](first-party-analytics.md) for the dashboard, local storage, privacy controls and future hosted setup.

YouTube imports now share successful public captions for 24 hours and coalesce simultaneous extraction requests. See [shared-caption-cache.md](shared-caption-cache.md) for local verification, cache boundaries, and the free-extractor benchmark.

See [pilot-budget.md](pilot-budget.md) for local preview instructions, current personal/shared limits, the 400-user budget model, survey questions, and heatmap setup recommendations.

