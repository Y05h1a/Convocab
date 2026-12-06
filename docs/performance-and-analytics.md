# Local performance review, caption fallbacks, and Clarity

November 6, 2026. No deployment, new analytics connection, third-party caption integration, or provider/model change was made.

## Changes completed

- About uses the same 23px heading and 13px descriptive-body styles as the preceding landing section. Its navigation link was removed.
- The italic landing notice now names contextual translations and audio uploads. Other user-facing generic references to “AI” were replaced with specific features or the provider's role; the proper name AssemblyAI is retained.
- Signed-in daily allowances are 100 translations and 3 uploads. Guest allowances are 30 translations and 1 upload. Shared daily/monthly limits remain in place, so these are personal maxima rather than guaranteed reservations.
- Audio uploads accept an optional title, trimmed and limited to 180 characters. Blank/omitted titles use the filename without its extension. The original filename still controls file validation; the chosen title does not control storage paths.
- Successful lookups are reused in the current workspace for up to 15 minutes, with at most 100 cached entries. The cache key includes the lesson, text, context and position. Simultaneous identical requests share one promise. Errors are not cached. Signing out/changing identities remounts the workspace and discards the cache. No lookup content is persisted in browser storage by this cache.
- A valid guest session no longer requires an extra session request before every lookup or import. The client renews its check near the server-returned expiry; the server continues to validate the cookie on every protected request.
- An allowance refresh uses one indexed MongoDB query instead of 15 signed-in or 18 guest queries. Hidden tabs skip polling, refresh requests do not overlap, and unrelated preference/flashcard mutations no longer trigger allowance reads.
- Pinyin generation is loaded on first selection, in parallel with translation; custom-lesson and label-generation interfaces load when needed. YouTube URL validation no longer imports the caption-processing module into the initial workspace.
- Successful `/api/lookup` responses now include `Server-Timing` durations for setup (including authentication/database initialization), context validation, quota checks and Gemini. They contain no text, user IDs or credentials. Error responses are not yet individually timed.

## What was measured

Two local production builds, headless Edge, 1280 × 720 default viewport, a fresh browser context for each of three visits to `/learn`, `LOCAL_PREVIEW=true`, with initial network activity settled before collecting resource entries:

| Metric | Before | After initial performance changes |
| --- | ---: | ---: |
| Decoded initial script bytes | 2,543,149 | 2,230,484 |
| Initial script resources | 10 | 13 |
| DOM ready, three runs | 741 / 98 / 94 ms | 665 / 117 / 111 ms |

The JavaScript reduction was **312,665 bytes, about 12.3%**, before compression. More small chunks are expected from code splitting. This is not a claim of a 12% faster page: the warm timing results varied, and the slower/lower-network-cost behavior on real devices needs measurement. The later copy, quota and title edits were small and were not a second benchmark. Localhost excludes real network latency, Clerk, MongoDB, Gemini and Clarity. No live paid translation was performed.

Use production builds for speed comparisons. `next dev` compiles routes and includes development tooling, so its first-load timing is not representative of the deployed experience:

```powershell
cd D:\Software\Convocab
$env:LOCAL_PREVIEW = 'true'
npm run build
npm run start -- --hostname 127.0.0.1 --port 3002
```

Inspect Network → `/api/lookup` → Timing/`Server-Timing` in a separately configured real integration test to distinguish database/quota overhead from Gemini response time. The local configuration currently names `gemini-3.5-flash-lite`; it was not changed. The earlier budget document's Gemini 2.5 Flash/Lite calculations are scenarios, not a measurement of that model's current bill.

## Can caption imports almost always avoid Supadata?

The current flow already tries the free `youtube-transcript` extractor first, then Supadata native captions. `YOUTUBE_FORCE_SUPADATA=true` is the explicit testing exception; it was not enabled in the inspected local file. Same-account ready lessons are reused before fetching captions again.

Free code is not the same as a reliable free hosted service. Two extractors contacting YouTube from the same blocked server IP may both fail. An alternate parser can recover from endpoint or response-format differences; it does not automatically create an independent network route. The [youtube-transcript-api maintainers](https://github.com/jdepoix/youtube-transcript-api) explicitly describe cloud-IP blocking.

Candidates to evaluate, not installed:

| Candidate | Free offering | Assessment |
| --- | --- | --- |
| [YouTube.js](https://github.com/LuanRT/YouTube.js) | Open-source JavaScript client for InnerTube | Locally tested November 6: zero successful Chinese results in 18 attempts; the existing extractor succeeded four times. Not integrated. See the [comparison](youtubejs-evaluation.md). |
| [youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api) | Open-source Python extractor | Mature alternative; needs a Python service/runtime and may require paid proxy infrastructure on cloud hosts. |
| [FreeTranscriptAPI](https://freetranscriptapi.com/) | Advertises 20 anonymous requests/hour/IP and 1,000 one-time signup credits | Tested November 6: all six Mandarin requests and the English control returned HTTP 500. Not integrated; see the [evaluation and rerun instructions](free-transcript-evaluation.md). Capacity is shared by the server's traffic, not per learner. |
| [YouTubeTranscript.dev](https://www.youtubetranscript.dev/youtube-transcript-api) | Advertises 10 credits/month | Small trial, not meaningful capacity for 400 users. Its [API](https://www.youtubetranscript.dev/api-docs) offers `captions_only`; avoid `auto` to prevent unexpected speech-to-text work. |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Open-source subtitle extraction | Better suited to a separate worker than a simple Next.js route. Its [token guide](https://github.com/yt-dlp/yt-dlp/wiki/PO-Token-Guide) documents additional token requirements, including subtitles; more ongoing maintenance. |
| [Official YouTube captions API](https://developers.google.com/youtube/data/reference/rest/v3/captions/download) | Quota-based API | Requires permission to edit the video. It is not a general fallback for arbitrary public videos. |

Proposed three-provider chain after validation: **current direct extractor → tested independent free-tier caption service → Supadata**. Before every provider, reuse a fresh authorized cached result. Enforce a total time budget so extra fallback layers do not simply add another long wait. Adding a second extractor on the same host is an option, but offers less independence than a separate service.

Shared public caption caching is now implemented locally with 24-hour expiry and request coalescing, while keeping titles, ownership and user edits separate. See [shared-caption-cache.md](shared-caption-cache.md) for behavior, validation, and the youtube-transcript-plus comparison (no coverage improvement, so not integrated). A manual SRT/VTT or timestamped-transcript import is another no-provider fallback; a parser exists, but the complete upload/paste flow would still need implementation. Neither alternative should silently synthesize missing Chinese captions or translate another language in place of native captions.

You can choose to run without a Supadata key, but direct extraction failures then remain failures. There is no evidence yet that any free alternative can make Supadata nearly unnecessary on the eventual production host. Evaluate the same representative Mandarin video set on that host, record success by layer and p50/p95 latency, and then choose the chain.

## Clarity in this Next.js stack

Clarity would be a browser-side analytics integration alongside the React UI. It does not belong between `/api/lookup` and Gemini and does not require another app database. No Clarity script, project, account or events have been enabled.

Microsoft [documents asynchronous loading](https://learn.microsoft.com/en-us/clarity/faq#will-clarity-reduce-my-sites-performance). Asynchronous does not mean zero browser cost: downloading/parsing a script, observing page changes, and sending telemetry use CPU, memory and bandwidth. Exact overhead for this app is unmeasured. It should not gate translation responses; it can still compete for resources on slower devices.

Recommended integration sequence:

1. Create a Clarity project for the eventual public domain and obtain its project ID. Add `NEXT_PUBLIC_CLARITY_PROJECT_ID`; the project ID is public, not a server secret. Keep it blank in normal local previews. Check the product's [audience restrictions](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-api): Microsoft says it should not be used for sites/apps targeting under-18 users.
2. Add a small client component mounted once by `src/app/layout.tsx`. Render it only when enabled, on the intended host, and after analytics consent. Use Next's `Script` with `strategy="lazyOnload"` for the generated Clarity bootstrap, so initial loading and idle browser work come first. Do not put it in a blocking `beforeInteractive` script, server lookup handler, or awaited import/translation function. Delayed loading can miss the earliest clicks; that is the tradeoff.
3. Enable Consent Mode in Clarity. Wire the current [ConsentV2 API](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2), using the documented case-sensitive keys. For analytics-only consent:

```js
window.clarity('consentv2', {
  analytics_Storage: 'granted',
  ad_Storage: 'denied',
});
```

   Until consent, do not inject the script or queue private events. On withdrawal, send denied states and stop application event emission; denial of cookie consent alone can still leave Clarity operating in cookieless mode, so do not describe that as “no collection”. A full opt-out must also prevent the script from running on subsequent loads. Consent UI/withdrawal behavior needs to be implemented before activation.

4. Configure [strict masking](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-masking). Add explicit `data-clarity-mask="true"` to transcripts, lookup meanings, saved vocabulary, recording titles, account details and custom lesson content. Only unmask static navigation/control labels needed for usability analysis. Verify recordings before broad collection; default masking alone is insufficient for arbitrary study text.
5. Use [custom events and tags](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-api): `import_succeeded`, `translation_succeeded`, `phrase_saved`, `review_completed`, `limit_reached`, plus a workspace-view tag (`learn`, `listen`, `bank`, `review`, `custom`). All these views share `/learn`, so URL-only reports blur them together. Events should contain no selected text, filenames, private links or email addresses. Keep authenticated participant counts separate from anonymous analytics visitor counts.
6. Compare the same production build with the integration on/off, using mobile CPU/network throttling and multiple runs. Check LCP, INP, long tasks, script/telemetry bytes, and the time from selecting a phrase to its meaning appearing. Re-run under normal scrolling and long transcript playback, not only on an idle landing page. Keep a kill switch and start with a small pilot if overhead is noticeable. Browser consent/identification affects how confidently analytics can count distinct visitors.

The lowest-impact initial scope is landing-page heatmaps, followed by masked Learn-page recording after the baseline is acceptable. That limits insight into learning interactions initially but lets performance be assessed before expanding coverage.

