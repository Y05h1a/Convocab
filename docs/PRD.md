# Convocab — Product Requirements Document

- **Version:** 2.0
- **Updated:** October 17, 2026
- **Baseline:** Implemented MVP through commit `9940536`
- **Audience:** Product, design, engineering, and reviewers

This document describes the current product and its acceptance criteria. It replaces the proposed scope in the [original v1.0 PRD](../output/pdf/Convocab_Product_Requirements.pdf) for implementation reference; the original remains available as a historical planning document. Requirements below describe implemented behavior unless explicitly marked as deferred or a validation target. They do not certify production readiness or measured learning outcomes.

## 1. Product purpose

Language learners encounter useful expressions in conversations, lectures, and online media that are difficult to capture and retain. Switching between a player, dictionary, notes, and flashcards interrupts listening and separates vocabulary from its original context.

Convocab connects these activities in one web application: **listen, understand, save, and practice**. Learners follow Mandarin transcripts, translate selected expressions into English, save them with pronunciation and source context, and revisit them through flashcards and generated lessons.

The primary audience is English-speaking Mandarin learners using authentic media or permitted recordings. The interface supports beginners through pinyin and translations while allowing more experienced learners to collect conversational, academic, business, and travel vocabulary. Pinyin is Mandarin romanization, not an English pronunciation system.

### Product objectives

- Capture a word, phrase, or complete sentence without losing the listening context.
- Preserve useful vocabulary independently of the continued availability of source media.
- Make saved material easy to review and reuse in contextual practice.
- Keep the application manageable as one Next.js deployment with managed external services.
- Limit avoidable AI requests by storing transcripts and generated lessons for reuse.

The MVP does not claim to measure fluency or prove improved retention. Future commercial viability depends on repeat use, language quality, and sustainable service costs.

## 2. Scope and user modes

| Mode | Available behavior | Persistence |
| --- | --- | --- |
| Local demo without service credentials | Text-only sample, manual or bundled meanings, word banks, editing, flashcards, and local preferences | Browser storage |
| Configured guest session | Demo features plus limited real YouTube imports, audio transcription, and Gemini lookups | Vocabulary remains in the browser; imported media/transcripts are temporary server data under an anonymous owner |
| Signed-in cloud workspace | Personal imports, cloud vocabulary and preferences, generated lessons, and batch usage-label suggestions | MongoDB Atlas and private Vercel Blob, scoped to the Clerk user ID |

Guest imports require configured cloud services and cleanup secrets. Guest sessions expire after 24 hours. Signing in opens the account's separate workspace; it does not migrate guest vocabulary or imports. Cross-device persistence applies to account data, not to an unfinished review session or the browser-specific lookup-panel position.

### Core journeys

1. **Start:** Open the introductory landing page. Use Log in to open Clerk directly, or Start learning to sign in or continue as a guest. Signed-in users can enter Learn directly from the main call to action.
2. **Study media:** Import a captioned YouTube URL or upload a recording, wait for the transcript, then play, seek, and follow the text.
3. **Capture vocabulary:** Select text, inspect or edit its pinyin and meaning, choose a word bank, and save the expression with its source context.
4. **Review:** Search or edit saved entries, move them between banks, or complete a configurable flashcard session.
5. **Practice in context:** Choose 5–10 saved entries, set a learning situation and difficulty, generate a lesson, and revisit its scene and exercises later.

## 3. Functional requirements

The `MVP-*` identifiers below apply to this revision and are distinct from the original PRD's proposed `FR01–FR19` requirements.

### MVP-01 — Entry, authentication, and navigation

- Provide a separate introductory landing page and a Learn workspace at `/learn`.
- Open Clerk directly from the header login control. Show the username, or an available account-name fallback, beside the account menu after sign-in.
- Keep sign-in and account management/sign-out in the same top-right location. Place the desktop Local demo status below Help; expose it in the footer on mobile.
- Provide Learn, Word banks, Flashcards, Lessons, My goals, Appearance, and Help access with direct page labels.
- Delegate credentials and account recovery to Clerk. Username/password and social sign-in options are configured in Clerk, not stored as application passwords in MongoDB.

**Acceptance:** A visitor can enter the demo without an account; an authenticated user can reach their library and account controls. Another account cannot retrieve or modify that library. Failed cloud loading is shown as an error rather than a successful save or an empty personal library.

### MVP-02 — Audio upload and transcription

- Accept MP3, WAV, and M4A recordings with an explicit confirmation that the user has permission to upload and process them.
- Enforce signed-in limits of 30 minutes and 50 MB per recording, and guest limits of 5 minutes and 10 MB.
- Upload directly to private Vercel Blob using scoped authorization. Verify stored size and audio metadata server-side before transcription.
- Request asynchronous Mandarin transcription from AssemblyAI using a temporary, recording-scoped media URL. Poll status while the transcript is open and reconcile it when reopened.
- Represent uploading, submitting, processing, ready, failed, and uncertain submission states. Do not automatically resubmit an ambiguous provider request that may already have been accepted.

**Acceptance:** Valid media produces ordered timed segments. Invalid or oversized media receives a recoverable error. Refreshing or reopening a processing recording resumes status checks without silently starting another transcription. Closing the browser does not cancel an accepted provider job. Uncertain submissions require operator reconciliation.

### MVP-03 — YouTube caption import and playback

- Accept a supported public YouTube URL and optional title. First attempt existing Chinese-caption extraction with `youtube-transcript`; use Supadata as the configured fallback.
- Request native captions only. Do not download video audio or invoke AssemblyAI to fill missing captions.
- Bound transcripts to two hours of caption timestamps, 100,000 characters, and 5,000 source cues, with additional per-cue validation.
- Reuse an existing successful import of the same video for the same owner. Separate users retain separate imports.
- Default the title to `Youtube - [video title]`, using the video ID if metadata is unavailable. Allow transcript titles to be edited in the listening studio.
- Detect player errors that indicate embedding is disabled. Explain the limitation and offer Open on YouTube while keeping the transcript available.

**Acceptance:** A captioned video opens with timed text; unavailable Chinese captions produce an explicit error rather than a generated transcript. Reopening a stored import makes no new caption retrieval. Blocked embedding does not prevent translation, saving, or transcript study. Caption seeking cannot control a separate external YouTube tab.

### MVP-04 — Listening workspace and waveform

- Synchronize phrase highlighting with actual player time; clicking timestamps seeks playback. Allow users to suspend transcript following while reading or selecting text.
- Provide audio playback controls and the YouTube player's supported controls.
- For uploaded recordings, decode audio in the browser into a full-duration amplitude timeline with timestamps, played-progress shading, a playhead, and pointer/keyboard seeking.
- Support waveform zoom up to 64× where recording length permits, viewport navigation, Fit recording, and Show playback position. Keep at least two seconds visible where possible.
- Keep audio playback usable if waveform preparation is slow or fails. YouTube embeds and the text-only sample do not receive a decoded audio timeline.

**Acceptance:** Play, pause, speed changes, and seeks preserve synchronization with available segment timestamps. Zoom reuses prepared waveform data without another AI request or repeated audio download. Highlighting follows phrases rather than promising word-level accuracy.

### MVP-05 — Selection, translation, and lookup

- Select up to 300 characters across consecutive transcript lines, with source context up to 1,200 characters. Exclude pinyin, controls, and timestamps from the saved selection.
- Provide a whole-line lookup button as an alternative to text selection.
- Ask Gemini to translate the entire selected expression in context, including every clause in a multi-line sentence. Return editable English meaning, pinyin, and suggested usage labels.
- Show pinyin above Chinese text using the same transcript-copy layout in the transcript and lookup panel.
- Use one nonmodal lookup panel that leaves the player visible. Initially position it near the selection; permit dragging and keyboard movement within the viewport.
- Remember a manually chosen panel position across selections and refreshes in the current browser, separately per account/demo. Near selection restores automatic positioning.
- Default Pause on selection to enabled, and allow users to disable it through playback controls. Save this preference with account settings or local demo settings.

**Acceptance:** A full sentence is translated as a sentence rather than only its last word. Moving or closing the panel does not change the selected source text. A translation error retains manual editing and saving. Save confirmation follows successful persistence; a failed save retains the draft for retry.

### MVP-06 — Vocabulary banks and usage labels

- Automatically create or reuse the Everyday Mandarin bank when an account loads its library; provide it in the demo as well.
- Create named banks and save entries containing Chinese text, pinyin, meaning, bank, source-text snapshot, transcript reference, timestamp, and original save date.
- Search by Chinese text, pinyin, meaning, and usage labels. Edit saved text, pronunciation, translation, and labels; move entries between existing banks; delete individual entries.
- Preserve entry identity, source context, timestamp, and review history when editing or moving. Reject a duplicate with the same text and meaning in the destination bank without merging or deleting entries.
- Support multiple register labels: casual, neutral, formal. Support multiple domain labels: everyday conversation, academic, business, travel. Empty groups mean unknown; region is excluded.
- Let signed-in users explicitly request suggestions for 1–20 existing entries. Fill missing label groups while preserving existing labels; skip entries changed during generation.
- Export the currently filtered vocabulary as UTF-8 text with escaped fields for text, pinyin, meaning, and context. This is an export, not a full-library backup/import system.

**Acceptance:** Saved entries survive refresh, and account entries are available on another signed-in device. Different meanings of the same expression can coexist. Deleting source media leaves saved vocabulary usable. Label suggestions are editable and do not imply exclusive or certain usage classifications.

### MVP-07 — Flashcards and pronunciation

- Configure a bank, card count, and prompts using characters, pinyin, and/or pronunciation audio, with at least one prompt enabled.
- Reveal the translation before recording a self-reported correct/incorrect answer. Show session totals and allow another round with missed cards.
- Persist completed review attempts and make retried submissions idempotent. Keep text review available if browser speech synthesis is unavailable.
- Treat interruption or cancellation caused by another pronunciation request as normal behavior, not an audio failure.

**Acceptance:** Completed answer counts reconcile with the session summary. A repeated submission does not create a duplicate attempt. A full page reload does not promise to resume an unfinished deck. Recall results are self-reports, not proficiency scores; spaced repetition is not implemented.

### MVP-08 — Saved vocabulary lessons

- Require sign-in and 5–10 distinct saved expressions. Allow an optional situation, beginner/intermediate/advanced difficulty, and casual/neutral/formal speech or Match my vocabulary.
- Optionally include short original context excerpts. Use saved meanings and usage labels to guide generation.
- Generate a short Mandarin scene with line-level pinyin and translations, a vocabulary reference, and fill-in-the-blank exercises derived from the scene.
- Save the generated material and selected vocabulary snapshot in MongoDB. Provide a paginated saved-lesson list and toggles for pinyin and translations.
- Reuse an unchanged owner/vocabulary/settings request. Changed vocabulary or settings may produce a new generation; moving an unchanged entry between banks does not require one.
- Preserve saved lessons if source vocabulary is subsequently edited or deleted. Exercise answers are temporary and reset when leaving the lesson.

**Acceptance:** Reopening a completed lesson and checking or restarting its exercises do not call Gemini. Concurrent identical generation requests share a reservation. Invalid or interrupted generation exposes an error or explicit retry; it does not silently consume repeated generation requests. This feature does not grade a learner's original free-form sentence.

### MVP-09 — Appearance, script, and goals

- Offer Studio Red as the default signed-out palette, additional light/dark presets including basic White and Black, and optional custom image backdrops.
- Accept JPG, PNG, or WebP backdrops up to 4 MB, at least 800 × 450 pixels, no more than 6000 pixels per side and 24 megapixels. Optimize the image before storage.
- Offer Traditional/Simplified display switching across transcripts, lookup, vocabulary, flashcards, and lessons using OpenCC, without AI requests.
- Preserve canonical saved text when switching scripts or selecting converted text. The saved-word editor exposes the original text rather than silently rewriting it.
- Prompt new signed-in users to choose a saving goal or skip. Allow later changes in My goals, with a target of 1–10,000 entries per day, week, or month.
- Show only the active goal period in the sidebar, with progress and encouraging messages. Count current entries by original save date in the saved account time zone; edits/moves do not add progress and deletions reduce it.

**Acceptance:** Account theme, backdrop, script, pause behavior, and goal preferences persist in MongoDB. Demo preferences remain local, except signed-out theme visits reset to Studio Red. Script conversion preserves the identity of a selected source phrase. Goal progress measures entries saved, not words mastered.

## 4. Experience and quality requirements

| Area | Required behavior or validation target |
| --- | --- |
| Layout | Give the two import actions clear visual priority on Learn. Use a quieter listening-library column on desktop and stack content on narrow screens. Keep titles readable and the footer spaced from the window edge. |
| Input and accessibility | Preserve visible focus, labeled controls, keyboard lookup, movable lookup controls, and keyboard waveform seeking. Maintain usable mobile layouts and text-based alternatives to pronunciation. A full accessibility audit remains outstanding. |
| Feedback | Show uploading/processing/loading states, actionable failures, and empty-state next actions. Do not imply that a Cloud workspace label proves database connectivity. |
| Failure isolation | Caption or transcription failure must not remove existing vocabulary. Gemini failure must leave manual meanings usable. Waveform or TTS failure must leave basic playback/text review usable. |
| Language quality | Keep machine-produced material editable where supported. Evaluate Mandarin transcription, polyphonic readings, contextual meaning, and generated scenes with human review; no accuracy percentage is established. Transcript segment editing is not implemented. |
| Responsiveness | Keep interaction feedback visible while awaiting providers. Measure lookup, save, and processing latency on the deployed app before setting service-level targets. Original PRD latency and availability targets are not measured commitments. |

## 5. Architecture, integrations, and data

The implementation is a single Next.js App Router application with React, TypeScript, and server API routes, deployed on Vercel. It uses managed asynchronous transcription and polling rather than a separate worker service or transcription webhook.

| Integration | Responsibility |
| --- | --- |
| Clerk | Identity, sign-in, account UI, and session authentication |
| MongoDB Atlas | Owner-scoped application records and daily usage counters |
| Private Vercel Blob | Uploaded recording storage and authorized media delivery |
| AssemblyAI | Asynchronous Mandarin transcription of uploaded audio |
| Gemini | Contextual translation/pinyin, usage-label suggestions, and lesson generation |
| `youtube-transcript` / Supadata | Existing Chinese captions, open-source first and native-caption fallback |
| YouTube IFrame Player API / oEmbed | Embedded playback, player errors, and video-title metadata |
| OpenCC / `pinyin-pro` | Script normalization/display conversion and baseline pinyin |
| Web Audio / Canvas / Web Speech | Browser waveform preparation/rendering and pronunciation |
| Vercel Cron | Expired guest-import cleanup, scheduled daily at 08:00 UTC |

Models are selected through server environment variables. Cloudflare Tunnel is only needed for local provider access when testing against a development machine; the Vercel deployment uses its public HTTPS origin.

### Persistence model

| Collection / location | Contents and ownership |
| --- | --- |
| `banks` | Owner and unique bank name |
| `words` | Owner, bank, text, pinyin, meaning, register/domain labels, source snapshot and timing |
| `lessons` | Imported recordings or YouTube transcripts, title, segments, processing state, provider/storage references, and guest expiry where applicable |
| `customLessons` | Generated vocabulary lessons, selected-entry snapshots, settings, content, generation state, and owner |
| `reviews` | Owner-scoped completed answer attempts with word ID, result, and timestamp |
| `preferences` | Account theme, backdrop, script, playback selection behavior, goal, and time zone |
| `usage` | Daily action counters; these are not a billing ledger |
| Browser storage | Demo vocabulary/reviews/preferences and per-identity lookup-panel position |

In the code, imported transcript items are called `lessons`; generated vocabulary exercises use `customLessons`. The user interface labels the latter simply Lessons.

## 6. Usage and operational boundaries

These limits describe application behavior at this baseline, not purchased entitlements or guaranteed provider availability. Daily counters reset at 00:00 UTC; a request that increments a counter can consume quota even if later processing fails. Provider quotas are shared across the configured accounts/projects and can stop a feature earlier.

| Action | Signed-in account | Guest session |
| --- | --- | --- |
| Upload reservation | 10/day; 30 minutes / 50 MB per recording | 1/day; 5 minutes / 10 MB per recording |
| YouTube import | 10 new attempts/day | 3 attempts/day |
| Translation lookup | 150/day | 20/day |
| New generated lesson | 5 attempts/day | Unavailable |
| Usage-label generation | 10 batches/day, up to 20 entries per batch | Unavailable |
| Vocabulary save / bank creation | 300 saves/day / 30 bank requests/day | Browser-local operations |
| Backdrop upload | 20 attempts/day | Browser-local processing |

All guests additionally share daily ceilings of 10 recordings, 30 YouTube imports, 200 lookups, and 100 new guest sessions. These controls are not a global spending cap for signed-in use. Reopening stored transcripts or generated lessons avoids regeneration; new lookups still use Gemini. Native YouTube caption retrieval never uses AssemblyAI credits.

The main library currently loads up to 50 transcript items, 1,000 vocabulary entries, and 2,000 review attempts. These are read/display limits, not automatic deletion thresholds. Generated lessons have separate pagination. Broader library pagination is deferred.

## 7. Privacy, authorization, and lifecycle

- Resolve identity server-side and scope private reads and writes to the owner. Guest routes opt into a signed, expiring HttpOnly session; account-only operations remain unavailable to guests.
- Keep database, Blob, and provider secrets on the server. Clerk's publishable key is intentionally public. Validate mutation origins against the configured application origin.
- Keep recordings private. Permit playback only for the owner or a valid temporary provider token; support seeking through authorized media delivery.
- Disclose that audio is processed by AssemblyAI and selected text/context by Gemini. Supadata receives video URLs when fallback retrieval is needed. Treat all submitted language as data, not application instructions.
- Retain signed-in media until explicitly deleted. Deletion removes owned Blob media and requests removal of the AssemblyAI transcript before removing the lesson record; saved vocabulary snapshots remain.
- Expire guest access after 24 hours. Cleanup allows a 15-minute grace period, then removes known provider jobs and Blob objects before deleting MongoDB records. Daily scheduling means physical deletion need not occur at the exact expiry time.
- Retain failed-cleanup records for retry. Ambiguous audio submissions without a known provider job ID require operator reconciliation; do not discard the only record of a potentially accepted job.

Automatic 30-day retention for account recordings and complete application-data deletion after Clerk account deletion remain deferred. This baseline does not establish backup/restore or provider-retention guarantees.

## 8. Acceptance and evaluation

### Release verification checklist

- [ ] A fresh local checkout opens the sample without service credentials; the hosted guest path follows its configured limits.
- [ ] Signed-in vocabulary and preferences survive refresh and a second device; two accounts cannot read or modify each other's content.
- [ ] A permitted short recording uploads, transcribes, plays, seeks, and produces a usable waveform; invalid file boundaries are rejected.
- [ ] Caption import handles both direct extraction and configured fallback; a video that blocks embedding leaves its transcript usable.
- [ ] A multi-line selection translates completely and saves its correct original text in both display scripts.
- [ ] Saved entries can be edited and moved without losing context or review history; duplicate conflicts are recoverable.
- [ ] Flashcards record answers once, tolerate interrupted pronunciation, and summarize results correctly.
- [ ] Generated lessons reopen without another generation request; changing settings and vocabulary has the intended cache behavior.
- [ ] Expired guest media becomes inaccessible and cleanup failure/retry paths preserve recoverable records.
- [ ] Core desktop, mobile, and keyboard flows remain usable with the account controls in the header.

The checklist defines verification scope, not a claim that every live-provider check has passed. Existing automated coverage includes unit/API tests and browser workflows; real credentials, provider availability, Mandarin quality, and deployment networking require separate checks. Run `npm run typecheck`, `npm test`, `npm run build`, and configured Playwright browser tests when application changes warrant them. See [development verification](development.md#verification).

### Product evaluation targets — not instrumented results

Assess time to the first saved phrase, successful import/save rates, return visits for review, corrections to AI output, and provider cost per completed learning loop. A useful loop is importing or opening material, saving an expression, and later reviewing it. Review metrics should be interpreted alongside user feedback and human language evaluation; completed cards and saving-goal counts alone do not demonstrate learning improvement. Dedicated product analytics and validated performance benchmarks remain future work.

## 9. Deferred scope and changes from the original PRD

| Original proposal / future idea | Current decision |
| --- | --- |
| Supabase/PostgreSQL or Firebase, separate queue/workers | Next.js + MongoDB Atlas + Clerk + private Blob; provider-managed transcription with polling |
| 200 MB audio and proposed 30-day retention | 50 MB signed-in cap; account recordings remain until deletion; temporary guests have scheduled cleanup |
| User-supplied SRT/VTT captions | URL-based existing-caption extraction with optional Supadata fallback; subtitle-file import is not implemented |
| Traditional Chinese plus optional Zhuyin | Traditional/Simplified display and pinyin; Zhuyin deferred |
| Blue default and resizable equal-width panels | Studio Red default, preset themes, responsive fixed layouts; user-resizable split panes deferred |
| Playback continues on selection by default | Pause on selection defaults on, with a saved opt-out |
| Transcript correction/version history | Saved vocabulary and title editing are implemented; transcript segment editing/history are deferred |
| Full text backup import/export and bank deletion | Filtered four-field text export and individual entry deletion; vocabulary import and bank deletion deferred |
| Written sentence generation and AI feedback | Saved scenes and cloze practice are implemented; learner-authored sentence grading is deferred |
| Resumable review sessions and spaced scheduling | Completed attempts persist; unfinished decks do not resume on reload; scheduling deferred |
| Spoken AI conversation and live transcription | On hold, including live transcription of videos without captions |
| Friends, shared banks/lessons, classrooms | No social sharing, collaboration, or educator controls in the MVP |
| Subscriptions, payments, and premium entitlements | No billing integration; future evaluation requires measured retention and operating costs |

Before expanding use, prioritize broader pagination, account-wide data deletion, signed-in retention controls, stronger operational monitoring, accessibility evaluation, and measured language quality. Social features, speech interaction, new languages, and pricing require their own product decisions; they are not commitments of this release.

## 10. References

- [Original PRD v1.0](../output/pdf/Convocab_Product_Requirements.pdf) — initial product intent and proposed scope.
- [Deployment guide](deployment.md) — service provisioning, environment variables, guest cleanup, and hosted testing.
- [Development guide](development.md) — operational details and troubleshooting; implementation source is authoritative where older descriptions differ.
- [API routes](../src/app/api/%5B...path%5D/route.ts), [domain validation](../src/lib/domain.ts), and [guest limits](../src/lib/guest.ts).
- [YouTube import](../src/lib/youtube-lessons.ts) and [caption adapters](../src/lib/youtube-captions.ts).
- [Generated lessons](../src/lib/custom-lessons.ts), [usage labels](../src/lib/word-usage.ts), and [preferences](../src/lib/preferences.ts).
- [Script conversion](../src/lib/chinese-script.ts), [guest cleanup](../src/lib/guest-cleanup.ts), and [automated tests](../tests).
