# First-party visitor analytics

Implemented locally, November 6, 2026. Nothing deployed. No Clarity, third-party tracking script, or paid analytics service was added.

## Open the dashboard

A local preview is running at **http://127.0.0.1:3003/analytics**. The site itself is http://127.0.0.1:3003/. To restart it:

```powershell
cd D:\Software\Convocab
$env:LOCAL_PREVIEW = 'true'
npm run dev -- --hostname 127.0.0.1 --port 3003
```

Development analytics is enabled by default unless `ANALYTICS_ENABLED=false`. It works with the credential-free demo; no MongoDB or provider calls are needed. Bind the development server to loopback as above. Only an explicit `LOCAL_PREVIEW=true` development process using local storage on loopback may preview reports without Clerk. A production build, MongoDB mode or public hostname cannot use that exception. Do not expose the development server through a public tunnel.

Events persist across restarts in `.local/analytics/events.json`, ignored by Git. This single-process file store is for local review, not distributed hosting. It serializes writes, replaces the file atomically, deduplicates event IDs and removes expired rows on writes. The old 100,000-event storage/reporting limits have been removed. Reports exclude events outside the selected 7/30/90-day window. Local mode still reads its JSON file into memory; use MongoDB for the public deployment. If no further writes occur, old rows remain on disk until the next write; retention is not a background cleanup service locally.

Local screenshots contain browser QA visits, **not real user recruitment**:

- [Desktop dashboard](images/analytics-desktop.png)
- [Mobile dashboard](images/analytics-mobile.png)

To begin a clean local experiment, stop the server and rename `events.json` to an archive name, then restart. Do not merge test data into the eventual production database. The dashboard has an **Exclude this browser from future tracking** button for your own testing; it excludes subsequent page views and feature events in that browser, without erasing prior data.

## Consent and what gets counted

The chosen policy is **consent-first**. A small prompt explains collection and offers Allow / No thanks. Usage privacy remains accessible at the bottom of the page.

- Before consent, or after declining, a page view includes only a random **event** ID, one of three allowlisted page paths, event name and server receipt time. No visitor/session identifier is stored. These page views cannot be deduplicated into people.
- After allowing, a random browser ID persists in first-party localStorage for up to 90 days. A per-tab session ID expires after 30 minutes without recorded activity. Signing in is unnecessary and does not replace the browser ID. Guest-only viewers are counted exactly like other consented browsers.
- A separate `convocab-analytics-consent` preference cookie contains only `allow` or `deny`, never a visitor identifier. It lasts 90 days and lets the server render the prompt or settings button correctly on the first paint, avoiding a late banner shift after hydration. It is written only when a choice is made.
- Allowing upgrades the **current page view** with those IDs without adding a second view. Earlier pages/actions are not retroactively linked or replayed. Events queued in another tab are discarded on flush if consent has since been withdrawn.
- No thanks/withdrawal removes this browser's persistent visitor ID and current tab's session ID and stops feature tracking. Previously stored events expire normally; the UI explains this. Re-consenting after withdrawal creates a new visitor ID, which can inflate estimated reach.
- If browser storage is unavailable, only unlinked page views are sent. Visitors who disable JavaScript, block the endpoint, close before it runs, or lose connectivity may be missed. Failed analytics requests never block the learning workflow and are not retried automatically.

This is pseudonymous analytics for consented visits, not verified real-person identity. One person using multiple devices can count more than once; shared browsers can count as one. Refusing consent contributes unlinked views to a separately labelled statistical reach estimate, never to the measured unique-browser count. Do **not** add unlinked page views directly to the unique count. The system cannot both respect the selected consent boundary and deduplicate every non-consenting visitor.

The payload never includes account IDs, emails, IP addresses, user-agent strings, referrers, query strings, filenames, video IDs, selected text, vocabulary, translations, or recordings. The hosting platform may separately keep ordinary HTTP logs; this feature does not configure those logs. Request credentials can travel normally on same-origin requests, but analytics ignores authentication cookies and does not persist them.

## Dashboard metrics and events

The report separately shows **consented unique browsers**, **unlinked page views**, and **estimated total visitors** across the selected period. The 200-visitor progress bar uses the clearly labelled estimate, alongside the measured browser count; it is not proof of 200 different people. Engagement and sessions remain consented-only. Daily unique counts overlap and must not be summed to obtain the pilot total.

The estimate is `measured unique browsers + unlinked page views / average page views per consented browser`, rounded once at the end. The average uses only consented browsers with page-view events in the selected period; feature-only records cannot distort that denominator. For example, 150 views from 100 consented browsers plus 120 unlinked views gives approximately 180 total visitors. No collection, consent or identifier behavior changes are needed.

Without a consented page-view sample, unlinked reach is shown as unavailable rather than inventing a ratio. With no unlinked views, the total equals measured browsers (zero for an empty report). Fewer than 30 sampled browsers triggers an early-estimate warning; 30 is a display heuristic, not a statistical confidence threshold. The model assumes similar viewing frequency in both groups. Consent selection bias, people appearing in both groups, devices, shared browsers and missed events can bias it in either direction. No confidence interval is claimed.

Events currently instrumented:

| Event | Meaning |
| --- | --- |
| Page view | Landing `/`, workspace `/learn`, or `/feedback` viewed; `/analytics` is excluded |
| Interaction | First non-privacy-control click and first scroll past 100 px on each page |
| Workspace view | Navigation to Learn, Listen, Word banks, Review, Custom lessons or Goals |
| Playback started | Native audio starts, or the YouTube player reports playing; resumes also count |
| Lookup requested | A valid text selection requests a lookup, including sample/local use |
| Translation received | A requested provider or cached translation is applied to the current selection |
| Phrase saved | A phrase is successfully stored in cloud or demo word bank |
| Review answered | A flashcard answer is stored, including demo mode |
| Audio submitted | Upload completes and the initial transcription-start request succeeds; not completion of transcription |
| Video imported | The YouTube import API succeeds, including reuse of an existing lesson |
| Limit reached / request failed | JSON API failures, classified by status and coarse feature; client-side lookup quota blocks are also recorded |
| Visible time | Consented visible-page intervals, emitted approximately every 15 seconds and on exit/visibility change |

The feature list is a baseline, not an exhaustive interaction log. It does not capture every click, keystroke, form edit, all error paths, or each custom-lesson generation step. Source text, correctness of individual answers and error messages are not recorded. An active browser tab does not prove attention; visible-time intervals are capped at 30 seconds to avoid counting long suspended periods. Session replay and heatmaps are not included.

“No interaction recorded” means a consented session/visitor has only page-view, visible-time or workspace-view events within the selected period. It does not prove they did nothing. Clicking the consent controls is deliberately excluded from engagement. Changing the date range can change this classification.

## Performance and security boundaries

The client is a small first-party component, not a third-party SDK. It sends the initial page view promptly, batches subsequent events for about two seconds, and uses keepalive requests on exit. The app never awaits analytics before imports, translation or playback. There is still script, network and storage overhead. A [local production-build benchmark](analytics-performance.md) found small page-load differences and no lookup blocking, including with stalled telemetry requests; hosted performance has not been measured. Visible-time tracking generates approximately four events/minute of visible consented use, so MongoDB costs scale with actual traffic.

The endpoint strictly allowlists names, paths and detail enums, rejects unknown fields, bounds streamed request bodies to 12 KB and batches to 20 events, checks Origin, and filters obvious bot/crawler/headless user agents. A bounded in-process rate guard is best-effort abuse mitigation, not strong bot protection or a distributed quota. Analytics remains client-reported and forgeable; it is not an audited proof of 200 human participants.

The read endpoint returns aggregates only and uses `private, no-store`. Both the dashboard's server page and report API independently check the authenticated Clerk user ID against the single server-only `ANALYTICS_OWNER_USER_ID`. A normal signed-in account is not sufficient. Missing/invalid configuration or authentication failure denies access. The old `ANALYTICS_ADMIN_TOKEN` and dashboard token field have been removed; a legacy token cannot authorize a report. Public event submission remains available so guest visits can be counted.

After deployment, sign in through the normal Convocab login with the owner's account and open `/analytics`. Obtain the owner ID from **Clerk Dashboard → Production → Users → your account** (the `user_…` ID, not an email/username). Set it in Vercel's server environment along with the production Clerk configuration; never use a `NEXT_PUBLIC_` prefix. This task configured the supplied owner ID only in ignored `.env.local`; no Vercel environment was modified. Unauthorized accounts receive a not-found page; signed-out visitors see a sign-in instruction. A changed/missing owner setting locks access on the next deployment.

## Future hosted configuration — not activated

Production tracking is **off by default**. When a deployment is separately authorized, configure these server variables before building:

```dotenv
ANALYTICS_ENABLED=true
ANALYTICS_STORAGE=mongodb
ANALYTICS_OWNER_USER_ID=<your production Clerk user_... ID>
```

Use the application's MongoDB configuration. Its `analyticsEvents` collection has a 90-day TTL index and a time-range index. Reports now aggregate totals, visitors, sessions, events, pages and UTC days in MongoDB; only compact counts reach the application. No raw-event fetch, truncation or 100,000-event rejection remains. Grouping uses scalar keys rather than growing arrays of visitor IDs, with `allowDiskUse` and a 30-second limit per query. A database timeout returns an availability error, never a silently partial report. Queries share a cutoff time but are not a transactional snapshot, so concurrent consent upgrades can cause small differences between metrics during active collection. Production does not write to an ephemeral local filesystem, and `localhost` does not bypass owner authentication in a production build. Confirm public Origin/proxy handling and your consent/privacy text on the eventual host before enabling it. No hosted database writes were made during this implementation.

## November 9 security and reporting update

Next.js is patched to 16.4.5, Zod to 4.6.7, Blob to 2.9.0, with compatible Undici/Vite dependency updates recorded in the lockfile. `@vercel/cli-config` pins an older vulnerable Zod; a scoped override reuses the app's patched Zod until that upstream pin is fixed. The npm audit includes development dependencies and reports zero advisories at the time of this update. Mingo is a development-only dependency used to execute aggregation pipelines against local fixtures; it is not part of the browser tracker or deployed reporting path.

Tests cover owner/non-owner/signed-out access, missing configuration, disabled auth, legacy tokens, production loopback denial, page gating and local preview restrictions. Aggregation results are compared to existing metric semantics, including fixtures exceeding 100,000 events and empty/unlinked-only periods. Local file persistence is tested beyond 100,000 events. These tests use a local pipeline emulator, not a hosted MongoDB deployment; hosted Clerk session and MongoDB integration verification still belongs in the pre-launch smoke test.

## Verification

Unit tests cover consent boundaries, malformed/private payload rejection, report authentication, identity deduplication, no-interaction classification, expiry, duplicate writes, concurrent local writes, withdrawals across tabs and admin test exclusion. A real local Edge test covers a passive unlinked guest, a consented page-only guest, returning identity, workspace interactions, withdrawal and desktop/mobile dashboard rendering. Production build and type checking are also checked. MongoDB deployment behavior is tested through code/unit boundaries, not a live hosted database.
