# Local demo review and 400-user pilot

Prepared November 6, 2026. All changes are local; no deployment, provider plan change, survey publication, or analytics activation has been performed.

## View locally

In PowerShell:

```powershell
cd D:\Software\Convocab
$env:LOCAL_PREVIEW = 'true'
npm run dev -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3000 and http://127.0.0.1:3000/learn. This explicit preview switch bypasses Clerk and disables cloud/provider features even if `.env.local` contains production credentials. It does not alter `.env.local`. The sample, manual vocabulary and local flashcards work. Open Help → Explore sample to inspect a transcript. Expand “Demo · Translation & upload limits” to see the allowances. Review the About section and Give feedback. Stop with Ctrl+C.

For real integration testing, use a **separate development database and provider configuration** before removing `LOCAL_PREVIEW`. Normal `npm run dev` uses `.env.local`. Upload transcription still requires the existing public HTTPS tunnel and Blob callback setup; loopback-only preview does not exercise those services. The visual previews make no paid AI requests. Never set `LOCAL_PREVIEW=true` on the public installation.

Screenshots are in `docs/images/demo-*.png` (1440px desktop and 390px mobile). Allowance screenshots show the expanded panel; it is collapsed by default.

## Enforced allowances

These are app guardrails, separate from your provider's actual plan quotas. Pacific calendar days/months are used. The source of truth is `src/lib/usage-policy.ts`; change those constants to adjust the pilot policy.

| Feature | Signed-in daily | Guest daily | Shared daily, all users | Shared monthly, all users |
| --- | ---: | ---: | ---: | ---: |
| Gemini translation | 50 | 10 | 600 | 12,000 |
| AssemblyAI upload reservations | 2 | 1 | 20 | 400 |
| Gemini custom lessons | 2 | Sign-in required | 20 | 400 |
| Gemini label batches | 2 | Sign-in required | 20 | 400 |
| New YouTube imports | 3 | 3 | 100 | 2,000 |

Signed-in audio: **15 minutes / 50 MB** per recording, **2 uploads/day**. Guest audio: **5 minutes / 10 MB**, **1 upload/day**. Size and actual decoded duration are checked server-side; the browser's claimed duration is not trusted. The 50 MB size cap remains: a 15-minute MP3 at 320 kbps is approximately 36 MB and fits; uncompressed WAV files can still exceed the cap.

Additional existing guest shared protections remain: 10 upload reservations, 30 video attempts and 200 translations per day. New sessions cannot bypass the shared budgets. Guest identifiers are temporary browser sessions, not verified unique humans.

Supadata native-caption requests have a separate shared monthly cap: `SUPADATA_MONTHLY_CAP=100` by default. Set 300 for Basic or 3000 for Pro only after choosing the corresponding plan. Each initial retrieval or alternate-language retry reserves one unit; polling an existing job does not reserve another. Native mode never silently buys AI-generated captions. Provider billing cycles can differ from this app's calendar month; provider exhaustion messages do not promise an app reset will restore credits.

MongoDB atomic counters admit work before provider calls. Reservations and failures count conservatively; there are no automatic paid retries or refunds after an uncertain response. Multi-counter reservations are not a transaction: a later shared-cap rejection can consume a personal attempt. Shared availability can change after the meter is read; server enforcement remains authoritative. The meter refreshes after mutations, on focus, and once per minute. A database failure blocks admission rather than allowing unmetered requests.

Existing saved custom lessons reuse their content. Existing transcripts, manual meanings, flashcards and device pronunciation do not call paid AI. Meter data is private and user-scoped. Personal remaining counts can be positive when a shared cap is exhausted; the lock and adjacent explanation identify that condition.

Messages name the failing provider. Only explicitly identified Gemini daily quota errors say to retry after midnight Pacific. Other 429s say to try later. A credit-exhaustion response asks the user to use saved material while funding is renewed. Unknown AssemblyAI submission outcomes remain locked against duplicate paid submissions.

## Pricing assumptions

USD, before tax; rates checked against provider sources. These are API-only estimates: Vercel hosting/Blob, MongoDB, Clerk, storage, bandwidth, and any paid analytics are separate. Existing recordings remain stored until deletion, so cumulative storage matters even after people stop visiting.

| Service | Planning rate | Effect on this app |
| --- | --- | --- |
| Gemini 2.5 Flash | $0.30 / million input tokens; $2.50 / million output tokens, including thinking | Current example model; translation, custom lessons and labels share the project quota |
| Gemini 2.5 Flash-Lite | $0.10 input / $0.40 output per million | Lower-cost candidate; validate Mandarin and structured output before switching |
| AssemblyAI Universal-2 | $0.15 / audio hour | Five minutes ≈ $0.0125; ten minutes ≈ $0.025 |
| Supadata Free | 100 credits/month | Suitable for a small caption fallback trial |
| Supadata Basic | $5/month equivalent, **$60 billed annually**, 300 credits/month | Small pilot; not a $5 month-to-month purchase |
| Supadata Pro | $17/month, 3,000 credits | Better for 400 users if caption fallback is common |

Sources: [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [Google Flash pricing explanation](https://developers.googleblog.com/en/gemini-2-5-thinking-model-updates/), [Google Flash-Lite pricing](https://developers.googleblog.com/en/gemini-25-flash-lite-is-now-stable-and-generally-available/), [AssemblyAI pricing](https://www.assemblyai.com/pricing), [Supadata pricing](https://supadata.ai/pricing).

Gemini free capacity is project/model/tier dependent, not 400 separate free allowances. Check AI Studio for the actual project's RPM, TPM and RPD. RPD resets at midnight Pacific; minute limits can recover sooner. Paid billing improves available capacity but does not remove rate limits. No dashboard, billing balance or real project quota was inspected. See [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).

## Demand model: 400 total users over a month

Study time is not billable by itself. Replaying audio, reading, and reviewing cards are different from uploading new audio or requesting a translation. The following are explicit scenarios, not a prediction of adoption.

Mixed cohort:

| Group | Users | Visits each | Minutes per visit | Translations per visit | Total translations |
| --- | ---: | ---: | ---: | ---: | ---: |
| Brief visitors | 240 | 1 | 10 | 5 | 1,200 |
| Returning learners | 120 | 3 | 20 | 12 | 4,320 |
| Enthusiasts | 40 | 8 | 40 | 20 | 6,400 |
| Total | 400 | 920 visits | 22,400 study minutes | — | 11,920 |

This fits 12,000 monthly translations narrowly and averages 397/day over 30 days. A clustered launch can still hit 600/day, so stagger invitations. The personal limit of 50 supports a normal session while keeping repeated use bounded. The 400-upload monthly cap provides capacity for one upload per participant on average, but is first-come-first-served, not a reserved entitlement for each person. With the new 15-minute maximum, it caps newly admitted transcription at about **100 hours / $15** at Universal-2's stated rate, excluding pre-existing reservations and other projects using the same provider account. Previously, the 10-minute maximum gave about 66.7 hours / $10.

### Fifteen-minute audio budget (November 6, 2026)

The configured model remains `universal-2`, currently [priced at $0.15/audio hour](https://www.assemblyai.com/pricing). No paid add-ons or multichannel transcription are requested. Cost = uploads × average minutes / 60 × $0.15. Raising the allowed duration does not change the cost of a shorter recording. A full-length upload rises from $0.025 at ten minutes to **$0.0375 at fifteen minutes**.

| Usage across 400 users | Audio hours | Transcription only |
| --- | ---: | ---: |
| Mixed trial: 160 upload nothing; 120 upload 5 min; 80 upload 10 min; 40 upload 15 min | 33.3 | $5.00 |
| Everyone uploads once, averaging 10 min | 66.7 | $10 |
| Everyone uploads once, all 15 min | 100 | $15 |
| Everyone uploads twice, all 15 min | 200 | $30 |
| Everyone uses two 15-minute uploads every day for 30 days | 6,000 | $900 |

The last two rows require raising shared caps and are **not possible with current defaults**: the app admits at most 20 uploads/day and 400/month across all users. At the new maximum that is about **$0.75/day and $15/month** of newly admitted base transcription. Serving 400 first uploads would take at least 20 days at the shared daily cap. The two-per-day personal allowance is a maximum, not reserved capacity. Guests and failed reservations can use part of the shared allowance.

For the current capped pilot, allocate **$15/month for transcription plus a small reserve**, or approximately $10–$15 if average admitted audio stays around 10–15 minutes. These figures exclude Blob storage/downloads, translation, hosting, tax and any existing provider jobs. Longer recordings also increase upload, decode and waveform work; this change does not promise unchanged processing speed. Caption caching does not reduce audio-transcription charges.

For token estimates, assume:

- Translation: 1,000 input + 250 output tokens → $0.000925/request.
- Custom lesson: 2,500 input + 2,000 output → $0.00575/lesson.
- Label batch: 2,000 input + 500 output → $0.00185/batch.

Output assumptions **include thinking**. Actual token use has not been measured and can be substantially higher. Cost formula: `(input tokens × 0.30 + output tokens × 2.50) / 1,000,000 + audio hours × 0.15 + caption plan`.

| Scenario for 400 users | Translation / lesson / label requests | New audio | Gemini estimate | AssemblyAI | Captions | Total API estimate |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Light trial: one short visit each | 2,000 / 40 / 40 | 100 × 5 min | $2.15 | $1.25 | Free, ≤100 retrievals | **$3.40** |
| Mixed cohort above | 11,920 / 240 / 200 | 120 × 5 min + 120 × 10 min | $12.78 | $4.50 | Pro, $17 | **$34.28** |
| Heavy, before app restrictions: 12 × 45-minute visits each, 30 translations/visit | 144,000 / 1,600 / 800 | 3,200 × 10 min | $143.88 | $80.00 | Pro, assuming ≤3,000 retrievals | **$240.88** |

The heavy scenario **will not be fully served by the new defaults**. Saved study continues, but new AI work stops at the caps. Its usage may also exceed the provider's rate limits even with billing enabled. At 200 users, variable costs roughly halve for the same mix; fixed plan fees do not.

## Low-budget options

### File-size increase to 50 MB

Signed-in uploads now allow 50 × 1,024 × 1,024 bytes, still with 15-minute duration and two-per-day limits. Guests retain 10 MB / five minutes / one-per-day limits. The browser, reservation schema, Blob token, and stored-file validation use the limits. Oversize errors are distinct from unsupported-format errors.

The duration-based Universal-2 transcription estimate is unchanged: up to $15 for 400 newly admitted full-length uploads. File size affects storage and delivery, not this base transcription rate. At 400 maximum-sized files, stored audio grows from approximately 8.4 GB to 21 GB. Keeping that entire collection for a full month costs roughly $0.19 versus $0.48 for storage alone at the displayed $0.023/GB-month rate, before allowances, regional differences, or plan fees. Signed-in recordings accumulate until deleted; 400 new files each month adds to existing storage.

[Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) also charges for delivery and operations. This app serves private files through a Function, so Blob transfer is only part of delivery cost; Function-to-client transfer and applicable origin/compute charges also matter. Playback, provider fetching, metadata validation, and waveform fetching can read audio more than once. At a constant number of full reads, maximum transferred bytes can rise 2.5×. Existing smaller files do not become more expensive just because the cap changed. Hobby's included storage is 1 GB, so a full 400-file cohort exceeds that allowance; do not interpret the illustrative paid storage price as a complete free-plan budget.

1. **$5–$10/month, constrained trial:** paid Gemini as needed, Universal-2, free Supadata fallback. Enough for the light scenario, but the 100-caption cap may arrive early. For a stricter budget reduce shared monthly limits to 3,000 translations, 100 lessons, 100 label batches and 100 uploads. Invite small batches. Do not promise every visitor a successful new import.
2. **$20–$30/month, cost-first mixed pilot:** test `gemini-2.5-flash-lite` first, use Universal-2 and Supadata Pro. Under the same mixed token assumptions, Gemini falls to about $2.72, for roughly **$24.22 total** with audio and captions. This model change is a recommendation, not applied. Use the existing provider tests plus human review of Mandarin translations before choosing it.
3. **$40–$50/month expected, reserve around $100:** keep Flash and Universal-2, add Pro only if the free caption fallback proves limiting. The original shorter-audio mixed scenario remains ~$34.28. Filling the installed app caps with 15-minute audio and typical token sizes is ~$46.14 with Pro. If every Gemini call reaches the current output caps (1,200 / 6,000 / 3,000), the same assumed input sizes yield ~$81.14 including audio and Pro. These retain the earlier Gemini model/token assumptions, not a measured bill for the locally configured model. Longer inputs can cost more: this is a sensitivity estimate, not a hard dollar ceiling.
4. **$275–$300/month:** consider only after observing heavy repeat usage and deciding to expand the caps; unnecessary for 200–400 mostly casual visitors.

The installed request caps are **not a dollar-denominated billing cutoff**. Keep provider balances/alerts under observation, avoid automatic credit recharge unless intended, and compare actual token usage with these estimates after the first 25–50 participants. No provider plan or billing setting was changed. When increasing request caps, re-check both spend and the actual provider quota; another API key in the same Gemini project is not extra quota.

## Google Forms draft

Use title **Convocab demo feedback**, description **About 2 minutes. Skip any question you prefer. Please do not include private recordings or personal information.** Avoid requiring login or collecting email for the main survey. Use optional questions and an optional separate follow-up contact question.

1. How would you describe your Mandarin level? Beginner / intermediate / advanced / native or heritage speaker.
2. Which features did you try? YouTube import / audio upload / phrase translation / saving words / flashcards / custom lessons / none yet. Checkboxes.
3. How easy was it to get from opening the app to your first useful phrase? 1–5, plus “I couldn't complete this”.
4. Which step felt confusing or stopped you? Short answer, optional.
5. How useful were the translations in their context? 1–5 / didn't try.
6. Which feature helped you most? Single choice from the feature list, plus “none yet”.
7. Did you reach a usage limit? No / yes and I understood what to do / yes but the message was unclear / not sure.
8. Would you use Convocab again? Definitely / probably / unsure / probably not / definitely not. Optional “Why?”
9. What is the one change you most want? Short answer.

The implemented **Give feedback** link points to an honest `/feedback` placeholder. After creating the form, put its **published response URL** in `NEXT_PUBLIC_FEEDBACK_URL`, restart locally, and test it. Public environment variables are bundled into client assets, so a later production change requires a rebuild. No form or external account was created in this task.

## Heatmaps and measuring 200 distinct users

[Microsoft Clarity](https://clarity.microsoft.com/) is a reasonable $0 starting point for click/scroll heatmaps, session recordings and identifying confusing interactions. It can reveal ignored import buttons, repeated clicks on disabled actions, and where learners stop scrolling. Compare mobile and desktop separately. Heatmaps alone will not tell you whether people actually learned or whether a translation was accurate; pair them with the survey and completion events.

Suggested later event funnel: `learn_opened → import_succeeded → translation_succeeded → phrase_saved → review_completed`. Also count provider-specific `limit_reached` events using only a provider and limit category, never the selected text or uploaded title. Track a custom view field because Learn, Word banks, Flashcards and Lessons share `/learn`; otherwise the different screens can be mixed together.

Before enabling recording, use [strict masking](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-masking) and mask transcripts, vocabulary, filenames and account areas explicitly. Wire [consent management](https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-management); analytics storage and ad storage are separate settings. Test that recordings and custom events contain no private study content. Exclude localhost and internal test traffic. No tracking script has been added or activated during this local review.

For the target of **200 different people**, use distinct signed-in account IDs with a defined engagement event (for example, saving a phrase or completing a review), not concurrent sessions or pageviews. Anonymous browser visitor IDs and 24-hour guest IDs cannot reliably deduplicate people across devices or cleared cookies. Report authenticated participants and anonymous visitors separately; do not claim guest-session totals represent verified unique people.

AssemblyAI also advertises a limited one-time trial credit (currently up to $50), which could cover this pilot's transcription if your account still has it. Do not treat it as a recurring monthly allowance or assume the account has unused credit. Its documented insufficient-funds response is HTTP 400 with a negative-balance error; the app recognizes that as a credit restriction. Sources: [AssemblyAI trial](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free), [AssemblyAI error reference](https://www.assemblyai.com/docs/pre-recorded-audio/guides/common_errors_and_solutions).

See [performance-and-analytics.md](performance-and-analytics.md) for the latest wording changes, upload titles, lookup optimizations, measured bundle sizes, caption fallback options, and the proposed Clarity integration.
