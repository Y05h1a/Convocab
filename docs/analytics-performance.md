# Local analytics performance check

Checked November 6, 2026. All changes and measurements are local; nothing was deployed.

## Consent prompt

The prompt is a non-modal card at the bottom left on the desktop landing page and across the bottom on mobile. Both choices remain visible at 390 × 844, without horizontal overflow. A subsequent deployment audit moved the desktop Learn notice to the bottom center to keep both Help controls accessible, and hides it temporarily while a lookup or dialog is open without changing consent. The measurements below predate that placement-only correction.

- [Desktop landing](images/analytics-consent-landing-desktop.png)
- [Mobile landing](images/analytics-consent-landing-mobile.png)
- [Desktop Learn](images/analytics-consent-learn-desktop.png)
- [Mobile Learn](images/analytics-consent-learn-mobile.png)

The first measurement exposed a late-rendering prompt: on throttled mobile it became the landing page's largest paint around 1.7 seconds, versus about 1.0 second without tracking. The prompt now renders in the initial HTML. A preference-only cookie remembers allow/deny for server rendering; it contains no visitor identifier and is set only after a choice. Anonymous visitor IDs still require consent. All measured visits after this fix had zero layout shift (CLS).

Reading the preference cookie makes routes using the root layout dynamically rendered when analytics is enabled. Landing and Learn were already dynamic; this also affects otherwise static routes such as Feedback. Recheck caching if static delivery is introduced later.

## Page loading

Median first contentful paint, milliseconds; five fresh-context visits per cell:

| Page / profile | Analytics disabled | First-visit prompt | Consented tracking |
| --- | ---: | ---: | ---: |
| Landing / desktop | 152 | 148 | 148 |
| Learn / desktop | 112 | 116 | 100 |
| Landing / throttled mobile | 1,016 | 1,056 | 1,068 |
| Learn / throttled mobile | 828 | 876 | 836 |

These small differences do not show a noticeable slowdown in this local sample. They are not a statistical guarantee. The consent text itself can become the largest-contentful-paint element, so comparing LCP with the open prompt is misleading. With the prompt closed, mobile Learn's median LCP was 5,304 ms without tracking and 5,372 ms with consented tracking. That existing startup delay is substantially larger than the observed analytics difference.

The initial page-view request body is 93–98 bytes without consent or 195–200 bytes with consent (excluding headers). Consented visible-time tracking creates approximately four events per minute, in addition to feature events.

## Translation responsiveness

All analytics requests were deliberately left unanswered while testing. Median of ten operations, milliseconds:

| Operation | CPU profile | Disabled | Consented |
| --- | --- | ---: | ---: |
| Open actual sample lookup panel | Desktop | 6.9 | 7.4 |
| Open actual sample lookup panel | 4× slowdown | 29.2 | 25.3 |
| Actual API client, controlled 500 ms lookup response | Desktop | 516.1 | 515.8 |
| Actual API client, controlled 500 ms lookup response | 4× slowdown | 516.5 | 516.8 |

Cached client lookups had a median below the timer's measurable precision in every group and made no additional lookup requests. Analytics requests do not block lookup completion. The lower panel time in one group should be treated as measurement variation, not an analytics speed improvement.

## Method and limits

- Production Next build, local loopback servers, Edge Chromium headless. Desktop 1440 × 900; mobile 390 × 844 with 4× CPU slowdown, 40 ms latency and roughly 1.6 Mbps download. Servers warmed before testing; browser contexts and caches fresh. Five rounds rotated mode order, totaling 60 page visits.
- Both servers use the same build, switching analytics at runtime. This measures runtime/widget overhead, not the bundle savings from deleting analytics code. Shared JavaScript and event hooks remain in both modes.
- Page-load analytics requests were intercepted with immediate 204 responses. Lookup-test analytics requests remained pending. Neither test measures hosted MongoDB, real internet connection contention, prolonged telemetry outages, or production server load.
- Lookup tests use the actual sample React panel separately from the actual API-client/cache code with controlled responses. No paid Gemini calls were made; provider latency and full authenticated translation rendering were not measured.
- These are emulated mobile measurements, not a physical-phone or hosted-site performance guarantee. Collect field measurements after any future deployment. Keep the existing Learn startup delay separate from analytics when investigating slow loading.

## Reproduce

Start the same local production build on ports 3004 and 3005 with `LOCAL_PREVIEW=true`, setting `ANALYTICS_ENABLED=true` and `false` respectively. Then run:

```powershell
node scripts/benchmark-analytics.mjs
node scripts/benchmark-analytics-lookups.mjs
```

Do not run CPU-intensive checks at the same time as the benchmarks. Raw results are in [page measurements](analytics-performance-results.json), [lookup measurements](analytics-lookup-performance.json), and [pre-fix measurements](analytics-performance-before.json). Scripts overwrite their result files and consent screenshots.
