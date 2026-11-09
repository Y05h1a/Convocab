# Shared captions and extractor comparison

Implemented locally on November 6, 2026. Nothing deployed. The provider chain remains **direct extraction → Supadata**.

## Shared cache

- Successful unauthenticated YouTube caption results are stored for **24 hours** in MongoDB's `youtubeCaptionCache` collection. This is separate from users' lesson records. The key combines video ID and a versioned Chinese-track selection policy; the returned track language is recorded with the result. A future language picker needs separate keys per requested language/policy.
- Cache hits skip both extraction providers, including the Supadata quota reservation. Normal per-user/shared import allowances still apply to creating lessons. Previously saved lessons continue to be reused without another import reservation.
- The payload contains provider captions, pinyin, timing, source provider, language, and the original video title if the provider supplied one. It never reads user lesson titles, edits, uploaded audio, vocabulary, or account IDs. Every caller receives a deep copy.
- Concurrent requests in one process share a promise. Across server instances, an atomic Mongo `_id` reservation elects one owner; others poll every 150 ms for its result. Reservations expire after 60 seconds, allowing recovery from a stopped process. Waiting callers stop after approximately 40 seconds with a short retry message. Normal provider network deadlines remain 12 seconds for direct extraction and 25 seconds for Supadata; processing/database overhead is additional.
- Expiry is checked on every read, independently of Mongo's asynchronous TTL cleanup. A TTL index removes expired cache entries. Failures are not cached. Failed providers release their reservation; failed cache writes do not discard otherwise successful captions. Owner tokens prevent stale writers from replacing another worker's reservation. Database read/reservation failures propagate instead of triggering uncontrolled duplicate paid calls.
- `YOUTUBE_FORCE_SUPADATA=true` bypasses the shared cache entirely for explicit provider testing. Do not leave it enabled for normal usage.

The first import still pays the normal provider cost plus cache database work. A hit needs one indexed database read and no extraction. Cross-server waiters can observe completion up to roughly one polling interval later, plus database/network time. Actual hosted Mongo latency has **not** been measured; this is not a promise of zero overhead on misses. If 20 users import one video within the freshness window, a successful retained cache entry can reduce 20 provider extractions to one. Different videos do not receive that saving. Publicly accessible/unlisted links are fetched without account cookies; users must still supply the video link and pass the existing import checks to receive a lesson. Freshness is bounded to 24 hours; upstream access changes are not rechecked on every cache hit.

## youtube-transcript-plus evaluation

Version 2.0.3 was installed only under ignored `tmp/transcript-plus-probe`. App dependencies are unchanged. Nine videos across four Mandarin-learning channels were tested twice with each extractor; order alternated in round two. Both used a 12-second deadline, the same Chinese-language preference order, and per-attempt response reuse. Plus retries were disabled. Caption text was cleaned using the app helper; nonempty captions, positive finite timing, and Han text were checked. This is extraction validation, not a full playback-alignment or transcription-accuracy evaluation.

| Measurement | Current extractor 1.3.1 | Plus 2.0.3 |
| --- | ---: | ---: |
| Usable Chinese attempts | 4 / 18 | 4 / 18 |
| Distinct successful videos | 2 | 2 (the same videos) |
| Median attempt, including failures | 762 ms | 878 ms |
| Successful attempts | 226–324 ms | 865–1,001 ms |
| Recovered current-extractor failures | — | **0** |

Plus required a video-page request in addition to player and subtitle requests on successful controls. Both returned English content for one `zh-TW`-labeled track, which the benchmark rejected. The other six videos returned no usable Chinese captions through either library. These are local, point-in-time results; caption absence in these responses does not prove a video has no captions in the browser. Simplified Chinese/automatic Mandarin success and production-host reliability remain unverified.

**Decision:** do not replace the current extractor or add Plus as another sequential fallback. It added no coverage and was slower on successful controls. No additional fallback timeout or retry delay was added to live imports. Full results: [transcript-plus-comparison.json](transcript-plus-comparison.json).

## Local verification

```powershell
cd D:\Software\Convocab
npm run typecheck
npx vitest run tests/caption-cache.test.ts tests/youtube-captions.test.ts tests/youtube-lessons.test.ts
```

These tests require no provider calls or database credentials. They cover cache reuse, independent returned copies, simultaneous calls, lost reservations, expiry, failed extraction retry, failed cache writes, stale owners, bounded waiting, and provider test-mode bypass. Database operations are mocked; no real Mongo integration/concurrency test was run.

To repeat the live free-provider comparison:

```powershell
npm install --prefix tmp/transcript-plus-probe --ignore-scripts --no-audit --no-fund youtube-transcript-plus@2.0.3
node scripts/compare-transcript-plus.mjs
node scripts/compare-transcript-plus.mjs --controls
```

For the local UI, run `npm run dev` and open http://localhost:3000/learn. The credential-free `LOCAL_PREVIEW=true` demo does not exercise real imports. To verify the cache end-to-end, use the normal configured app with a **local/test Mongo database**, import the same captioned video under two test accounts, and inspect the single cache record and separate owned lessons. Set different titles to confirm they stay separate. No visual UI changed, so a screenshot would not show the caching behavior. No live cloud database was used for this implementation's tests.
