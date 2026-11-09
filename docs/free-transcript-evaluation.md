# FreeTranscriptAPI evaluation

Tested locally on November 6, 2026, at 21:55 UTC using anonymous requests to the [documented API](https://freetranscriptapi.com/docs). **Do not add to the import chain yet:** none of the six Mandarin video requests returned captions.

| Channel | Video ID | HTTP | Total response time |
| --- | --- | ---: | ---: |
| Mandarin Corner | `8EXHCbzYHq0` | 500 | 665 ms |
| Mandarin Corner | `-PuMbqtnA3g` | 500 | 589 ms |
| Easy Mandarin | `UqPJ6575ff0` | 500 | 242 ms |
| Easy Mandarin | `rGdnm7XTpVA` | 500 | 216 ms |
| Taiwan Mandarin Mavis | `KYoOuljprCQ` | 500 | 549 ms |
| Taiwan Mandarin Mavis | `8bDDMBGFm_0` | 500 | 237 ms |

Video IDs came from these channels' public YouTube video pages. Requests used `lang=zh&format=json` with an eight-second timeout. All returned `internal_error`, not a no-captions or rate-limit response. Median failure latency was approximately 396 ms; range 216–665 ms.

Controls: `/health` returned 200 in 198 ms; the Mandarin language-listing request returned 500 in 237 ms; a repeated Mandarin request returned 500 in 244 ms; the documentation's English example (`dQw4w9WgXcQ`, default language) returned 500 in 252 ms. A preliminary request to that example with `lang=zh` also returned 500. No credentials, paid provider calls, or app database writes were used.

This is a point-in-time failure of the anonymous service from this machine, not proof that it never works. No captions were returned, so Mandarin accuracy, script variants, timestamp alignment, and successful-request latency could not be assessed. Caption availability on the six videos was not independently established; the failing English control and language-list endpoint make the service unsuitable for integration regardless. Authenticated behavior and production-host behavior remain untested.

The application still uses **direct extraction → Supadata**. No additional network call, timeout, dependency, or feature flag was added to the import path, so this evaluation adds no import latency. Nothing was deployed.

## Repeat the evaluation

```powershell
cd D:\Software\Convocab
node scripts/probe-free-transcript.mjs
```

The standalone probe issues ten sequential public requests and prints a JSON summary without transcript content. It checks returned language, Han text, and numeric, ordered timestamps when captions are available; these checks do not establish transcription accuracy or playback alignment. Anonymous capacity is documented as 20 requests/hour/IP, with an additional shared daily cap, so avoid repeated runs within an hour.

Before reconsidering integration, obtain successful results across simplified/traditional Mandarin and manual/automatic captions with independently verified tracks, then repeat across different times and the intended hosting environment. Manually inspect text and playback alignment. Require a short deadline for this layer (initial target: one second), skip it during a cooldown after service failures or rate limits, and retain Supadata for recovery. If useful results cannot arrive within that budget, a sequential extra fallback does not meet the user's latency requirement. The API's preferred language can fall back to another language, so the application must reject non-Chinese results rather than trusting `lang=zh`.
