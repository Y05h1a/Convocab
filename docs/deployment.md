# Deploy Convocab to Vercel

This guide deploys the existing Next.js app, including its API routes. MongoDB Atlas, Clerk, private Vercel Blob, AssemblyAI, Gemini, and optional Supadata remain external services. No Cloudflare tunnel or local server is needed for the hosted app.

## 1. Prepare the repository

Run commands from the project folder containing `package.json`. On this Windows checkout:

```powershell
Set-Location D:\Software\Convocab
git status --short
git check-ignore .env.local
git ls-files -- .env.local
```

`git check-ignore` should print `.env.local`; `git ls-files` should print nothing. The included `.gitignore` excludes `.env*` except the safe `.env.example` template, plus `node_modules`, `.next`, `.vercel`, and temporary/test output. Keep `.env.local` on your computer. Add credentials through Vercel's environment variable settings, not through a committed file. Only the Clerk publishable key belongs in a `NEXT_PUBLIC_` variable.

If an environment file is ever tracked, ignoring it does not untrack it. Remove it from Git's index with `git rm --cached -- .env.local` (this keeps the local file). If real secrets have already been pushed, rotate those credentials; a later deletion does not remove them from history.

Review the files you intend to publish, commit the application source, `package.json`, `package-lock.json`, configuration, `.env.example`, and documentation, and push to a Git repository supported by Vercel. GitHub Desktop or your usual Git workflow is sufficient. Do not force-add ignored files. A private repository works too.

Before pushing, verify the application:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Run `npm.cmd ci` first on a fresh checkout without dependencies. Vercel installs dependencies separately during its build.

## 2. Choose a test deployment or a public launch

**Hosted testing:** keep the matching Clerk development keys you already use (`pk_test_...` and `sk_test_...`). This preserves the existing Clerk identities. Reusing the same MongoDB database and private Blob store lets those accounts access their current saved material. This is still a test app, even if you deploy it into Vercel's environment named **Production**. Clerk's development instance has development limits; it is not the public-launch configuration. See [Clerk environments](https://clerk.com/docs/guides/development/managing-environments).

**Public launch:** configure a Clerk production instance with a domain you own, its DNS records, and production OAuth credentials if you enable Google sign-in. Use its matching `pk_live_...` and `sk_live_...` keys in Vercel. Clerk development and production users are separate. Convocab keys data by Clerk user ID, so switching instances does not automatically attach old test word banks to a newly created production account, even with the same email. See [Clerk's production setup](https://clerk.com/docs/guides/development/deployment/production).

Do not mix a publishable key from one Clerk instance with a secret key from another. No Clerk webhook or custom sign-in route is required by this app's modal sign-in flow.

## 3. Import the project

In Vercel, choose **Add New → Project**, connect your Git provider, and import the repository. Use these settings:

| Setting          | Value                                                               |
| ---------------- | ------------------------------------------------------------------- |
| Framework preset | Next.js                                                             |
| Root directory   | Folder containing `package.json`; repository root for this checkout |
| Install command  | `npm ci`                                                            |
| Build command    | `npm run build`                                                     |
| Output directory | Leave the Next.js default; do not set `out`                         |
| Node.js          | 24.x, matching the runtime used for recent local verification       |

The package's current `node >=22` range is compatible with Node 24. Vercel's package-engine rules can override the dashboard's version selection; check the build log. See [supported Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

You can deploy the credential-free demo first to establish the project and its domain. Then configure the services below and redeploy. Copy the **stable production domain** from the project's Domains settings, such as `https://your-project.vercel.app`; do not use a URL specific to one deployment. The example domain in this guide is a placeholder, not a reserved address.

## 4. Add environment variables

Open **Project → Settings → Environment Variables**. For your first hosted deployment, select **Production** for these values. Enter the raw value without surrounding quotes. Use Secret/sensitive storage for credentials where available. Changing variables requires a new deployment; it does not change an already running deployment. See [Vercel environment variables](https://vercel.com/docs/environment-variables).

| Variable                            | Value to add                                                              | Purpose                                                           |
| ----------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Publishable key from the chosen Clerk instance                            | Browser sign-in; intentionally public                             |
| `CLERK_SECRET_KEY`                  | Matching Clerk secret key                                                 | Server authentication                                             |
| `MONGODB_URI`                       | Atlas driver connection string containing the database user's credentials | Account storage; server-only                                      |
| `MONGODB_DB`                        | `convocab` for the existing database                                      | Must match the database user's permissions                        |
| `BLOB_READ_WRITE_TOKEN`             | Token for your **private** Blob store                                     | Uploads, playback, and deletion                                   |
| `ASSEMBLYAI_API_KEY`                | Existing AssemblyAI API key                                               | Uploaded-audio transcription                                      |
| `ASSEMBLYAI_SPEECH_MODEL`           | `universal-2`, the current adapter default, if available on your account  | Mandarin transcription model                                      |
| `GEMINI_API_KEY`                    | Existing working Gemini API key                                           | Translation, lessons, and usage labels                            |
| `GEMINI_MODEL`                      | The exact model ID currently working in your local setup                  | Must support the app's structured JSON output                     |
| `SUPADATA_API_KEY`                  | Existing Supadata key                                                     | Recommended fallback when direct YouTube caption extraction fails |
| `YOUTUBE_FORCE_SUPADATA`            | `false`                                                                   | Keep open-source extraction first, Supadata second                |
| `APP_URL`                           | `https://your-project.vercel.app` or your canonical custom domain         | Request-origin checks and AssemblyAI audio retrieval              |
| `VERCEL_BLOB_CALLBACK_URL`          | The **same HTTPS origin** as `APP_URL`                                    | Explicit Blob callback origin                                     |
| `MEDIA_SIGNING_SECRET`              | Random server-only secret of at least 32 characters                       | Expiring access to private audio for AssemblyAI                   |
| `CRON_SECRET`                       | A separate random server-only secret of at least 32 characters            | Enables guest imports and authenticates daily cleanup             |

Leave **`NODE_DNS_SERVERS` unset on Vercel** unless a diagnosed deployment DNS issue requires it. It was a local troubleshooting override, not a normal deployment requirement. Do not manually set Vercel-managed variables such as `VERCEL_URL`, or add `NODE_ENV` to enable production mode.

Generate a media secret locally if you do not already have one:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the result directly into the environment setting, not the README or Git. Keep it stable across ordinary redeployments. Rotating it invalidates outstanding signed audio URLs.

Missing service credentials disable related functionality: Clerk plus MongoDB enables account persistence; audio uploads also require Blob, AssemblyAI, an HTTPS `APP_URL`, and the media secret. Gemini enables AI translation and generation. Supadata is optional, but cloud-hosted YouTube extraction can be blocked, so configure it for a more reliable caption import.

## 5. Connect storage and authentication

### MongoDB Atlas

Use the Atlas-provided URI and your application database user, such as `convocab_app`, with read/write permission for `convocab`. URL-encode special characters in the password. The Atlas project name and cluster display name do not need to match the database name.

Vercel's default outbound addresses are dynamic; adding only your home IP does not allow hosted functions to connect. If your plan has static egress, add those addresses to Atlas's IP access list. A simple pilot alternative is an Atlas `0.0.0.0/0` entry, which permits connection attempts from any IP; authentication is still required, but network restriction is lost. Use a strong, dedicated database password and limited database permissions if choosing this option. See [Vercel egress options](https://vercel.com/kb/guide/how-to-allowlist-deployment-ip-address) and [Atlas IP access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/).

### Private Vercel Blob

Connect the **existing private store** to the Vercel project if you want to keep playing previously uploaded recordings. Include the Production environment in the store connection and verify that the variable is named exactly `BLOB_READ_WRITE_TOKEN`. Connecting a new empty store does not migrate old media. For a new environment with a new database, create a private store under the project's Storage section. See [Vercel Blob client uploads](https://vercel.com/docs/vercel-blob/client-upload).

Convocab uses `handleUpload` and its read-write token, not an OIDC-only integration. Audio uploads already go directly from the browser to Blob. Do not change the store to public or add a separate upload server.

### Clerk

For hosted testing, verify sign-in on the Vercel domain with your existing development instance. For launch, finish Clerk's production domain/DNS and Google OAuth setup before switching to live keys. If you configured custom redirect or origin allowlists, update them for the chosen domain. The application opens Clerk's sign-in modal; no new `/sign-in` page needs to be created.

### Enable username and password accounts

In the Clerk Dashboard, select the same application and instance as the deployed keys. Under **User & authentication**, enable **Username** (including use at sign-in) and **Password** sign-up/sign-in. Keep email enabled and verified for recovery. Save the settings, then test **Create an account** in a private browser window. The existing Clerk components pick up these settings; Google/Microsoft can remain optional. No passwords should be stored in MongoDB. See [Clerk sign-up and sign-in options](https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options).

### Enable real guest imports

Add a new random 32+ character `CRON_SECRET` as a **Secret** in Vercel Production, then deploy this code. Generate it with the same Node command above, separately from `MEDIA_SIGNING_SECRET`. Both secrets and Clerk/MongoDB must be configured for guest imports; audio also needs the usual Blob/AssemblyAI settings. No new API keys are needed.

`vercel.json` schedules `/api/cron/guest-cleanup` daily at 08:00 UTC. Vercel attaches `CRON_SECRET` as a Bearer authorization header. In **Settings → Cron Jobs**, confirm the job is enabled and inspect its logs after running it. See [Vercel cron management](https://vercel.com/docs/cron-jobs/manage-cron-jobs). Cron schedules run in Production; keep guest imports disabled in Preview by omitting `CRON_SECRET`, or arrange a separate scheduler for an isolated preview database.

Guest sessions use a signed HttpOnly cookie, expire after 24 hours, and have no access to account data. Imported recordings and transcripts are stored temporarily under an anonymous owner. After expiration they become inaccessible; the daily job deletes AssemblyAI jobs, private Blob files, and then MongoDB lesson records. Failed deletions keep their records for retry on the next run. Physical deletion normally occurs on the next daily run, not at the exact expiration time. Monitor non-200 cleanup responses and rerun the job if a backlog remains. Do not disable cleanup while guest imports are enabled.

Per guest, daily limits are 1 recording (5 minutes / 10 MB), 3 YouTube imports, 30 translations and 1 generated lesson. Across all guests, the daily ceilings are 10 recordings, 30 YouTube imports, 200 translations and 100 new sessions. Quotas reset at midnight Pacific and count attempts, so failed requests can consume allowance. Real demo processing uses your provider credits. Limits are defined in `src/lib/guest.ts` and `src/lib/guest-limits.ts`.

Guest word banks and reviews remain in browser storage. After signing in, users can explicitly import guest words and word banks into their account; recordings and review history are not transferred. The browser copy is retained. For local guest testing, add `CRON_SECRET` to `.env.local` and run the cleanup route using a Bearer header yourself; Vercel does not schedule local jobs. Never send the secret in a URL or commit it.

If a guest audio submission timed out before its provider job ID was stored (`submitting` or `submission_unknown`), cleanup removes its Blob audio but retains the record and reports failure. Reconcile the potential job in AssemblyAI and save its job ID for cleanup, or confirm that no job was accepted before marking the record `failed`. This prevents silently discarding the only reference to an uncertain provider submission.

## 6. Replace the Cloudflare tunnel

In **Vercel's Production environment**, replace the tunnel values with the stable app origin:

```dotenv
APP_URL=https://your-project.vercel.app
VERCEL_BLOB_CALLBACK_URL=https://your-project.vercel.app
```

Use `https://`, with **no trailing slash and no path**. In particular, do not append `/api/upload`: the installed Blob SDK adds that route. The SDK can derive a Vercel callback automatically, but setting this explicit origin keeps both services aimed at the domain you intend to use.

This app compares write-request origins with `APP_URL`. Open the app at that exact origin. A custom domain, a `www` variant, and a generated deployment URL are different origins; using a different one can cause **Request origin is not allowed**. Pick a canonical domain and redirect other public aliases to it where appropriate.

In **Project → Settings → Deployment Protection**, make sure this production domain is reachable by external services. Standard Protection leaves production domains accessible while protecting other deployment URLs. AssemblyAI cannot complete an interactive Vercel login to fetch audio. Convocab itself still checks signed media tokens and account permissions. Do not remove those application checks. See [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection).

Redeploy after changing the variables. The hosted app now runs on Vercel and remains available when your computer, `npm run dev`, and cloudflared are stopped. No AssemblyAI webhook URL needs changing: this implementation polls transcription jobs, and gives AssemblyAI its media URL when submitting a job.

Your local `.env.local` remains independent:

| Where you run the app                            | `APP_URL`                                     | `VERCEL_BLOB_CALLBACK_URL` |
| ------------------------------------------------ | --------------------------------------------- | -------------------------- |
| Vercel production                                | Stable public HTTPS app origin                | Same HTTPS origin          |
| Local development without audio-provider testing | `http://localhost:3000`                       | Unset                      |
| Local audio-provider testing through a tunnel    | Current `https://...trycloudflare.com` origin | Same tunnel origin         |

Do not replace your local `APP_URL` with the Vercel domain while browsing localhost; that would fail the origin check. You only need another tunnel when testing local audio uploads/transcription. Stopping it does not affect the hosted application.

## 7. Redeploy and verify

In **Deployments**, redeploy the latest production deployment after saving configuration, or push a new commit to the configured production branch. Open the stable production domain, including in a private browser window to check that Vercel is not intercepting it with a login screen.

1. Confirm the Studio Red introductory page appears at `/`. Choose **Start learning**, then test both sign-in and **Continue without an account**. Both should open `/learn`.
2. Sign in, open Word banks, save a phrase, and refresh. The Cloud workspace label alone does not prove MongoDB connected.
3. Import a public YouTube video with Chinese captions. Select a phrase, translate it, and save it.
4. Upload a short MP3 or M4A before trying a long recording. Check transcription, playback, the waveform, and seeking.
5. Generate a lesson from 5–10 saved entries. Reopen it to confirm it was saved.
6. Use a second account to confirm its library and word banks are separate.

The Next.js circular development indicator is absent from production builds. Any Vercel Toolbar shown to project members is a separate Vercel feature.

## Preview deployments and future updates

Vercel's Production and Preview variables are separate. Begin with one working production-domain test deployment. For branch previews, use a separate test database/store and Clerk development keys where practical. Configure `APP_URL` and the callback origin for a stable preview/branch domain, and browse that domain. Do not blindly reuse production `APP_URL` on arbitrary preview URLs: Convocab's origin check will reject their writes. Protected previews also need an explicit provider-access strategy before testing transcription; the current app does not attach Vercel protection-bypass tokens to media URLs.

Push normal UI/code changes to the repository to trigger new deployments. The stable production domain stays the same; no tunnel or URL edits are needed for each release. Database and Blob contents persist independently of deployments. AI quotas remain shared across the provider accounts used by your keys, and deploying does not reset them.

## Troubleshooting

| Symptom                                               | Check                                                                                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Demo mode or missing sign-in                          | Both matching Clerk keys must be present in the deployed environment; redeploy after adding them.                                          |
| Cloud workspace, but library returns 500              | Check Vercel runtime logs, Atlas network access, URI encoding, database permissions, and `MONGODB_DB`.                                     |
| Writes return 403                                     | Browser origin must exactly match `APP_URL`.                                                                                               |
| Upload disabled                                       | Blob token, AssemblyAI key, media secret length, HTTPS app URL, and signed-in cloud mode.                                                  |
| Upload succeeds but transcription cannot fetch audio  | Correct public `APP_URL`, reachable `/api/media/...`, deployment protection, private-store token, and media-signing secret.                |
| Blob callbacks fail                                   | Callback is an HTTPS origin without a path/trailing slash; store token matches; route is not blocked by Vercel protection.                 |
| JSON error containing `<!DOCTYPE`                     | Inspect the response status and runtime logs; a protection/login page or routing error may be returning HTML.                              |
| Existing data seems missing after changing Clerk keys | Development and production accounts have different identities; no automatic owner migration is implemented.                                |
| AI request times out or reports quota                 | Provider model/key availability, provider quotas, and Vercel function duration settings. AI generation routes request a 60-second maximum. |

See [development and feature details](development.md) for service behavior, app limits, and local troubleshooting.

## Guest-word import and user-facing limit messages

Guest vocabulary is now offered for import after signing in (new and existing accounts). The user explicitly selects **Import guest words**, then **Import words**. The browser copy is retained, even after success. Bank names, text, pinyin, meaning, context and labels transfer. Recordings, transcripts, source playback links, review history and generated lessons do not transfer. Matching text and meaning in the same named bank are skipped; existing entries are not overwritten. Confirmed imports are remembered separately for each account. Interrupted imports can resume. The endpoint requires an authenticated account, checks the request origin and expected account identity, accepts bounded vocabulary fields only, and applies the existing word-save/bank-creation quotas. It never accepts a guest recording's owner or source ID as account ownership.

The messages below are the application-controlled messages. Provider names belong in operator documentation and processing disclosures, not in limit errors. Provider ceilings can change independently of the application allowances; a generic service-rate response does not justify promising a specific reset time.

### Application allowances

| Activity | Signed-in / guest per day | Shared day / month |
| --- | --- | --- |
| Translation | 100 / 30 | 600 / 12,000; guests additionally share 200/day |
| Audio upload | 3 / 1 | 20 / 400; guests additionally share 10/day |
| Video import | 5 / 3 | 100 / 2,000; guests additionally share 30/day |
| Lesson creation | 3 / 1 | 20 / 400 |
| Automatic vocabulary suggestions | 2 batches / unavailable | 20 / 400; background failures do not interrupt study |
| Word saving, including imports | 300 / browser-local | No additional app-wide save cap |
| Word bank creation, including imports | 30 / browser-local | No additional app-wide bank cap |
| Background-image upload | 20 / browser-local | No additional app-wide image cap |
| New guest sessions | 100 shared/day | Existing valid guest sessions remain usable |

Daily application quotas reset at midnight Pacific; monthly application counters reset on the 1st, Pacific time. Failed attempts can consume allowances. The exact message templates are:

- Personal: **Your daily {activity} allowance is used up. Resets at midnight Pacific.**
- Shared: **Demo-wide daily {activity} limit reached (shared by all users). Resets at midnight Pacific.**
- Monthly: **Demo-wide monthly {activity} limit reached (shared by all users). Resets on the 1st (Pacific time).**
- New guest sessions: **Today's guest places are full. Try after midnight Pacific, or sign in to an existing account.**

Activity names are translation, audio upload, video import, lesson creation, vocabulary suggestion, word saving, word bank creation, and background upload. Guest-pool restrictions identify guest translation, guest audio upload, or guest video import.

### Provider, storage and hosting limits

| Condition | Message |
| --- | --- |
| Gemini explicitly reports a daily quota | **Translation is paused for everyone: the demo’s daily service limit is reached. Try after midnight Pacific.** Lesson creation and Vocabulary suggestions use their own feature names. |
| Gemini, AssemblyAI or Supadata credits exhausted | **{Feature} is paused for everyone: this demo’s credits are used up. Please try again later.** Features: Translation, Lesson creation, Vocabulary suggestions, Audio transcription, Video import. |
| Provider 429 without a reliable reset classification | **{Feature} is temporarily limited for the whole demo. Please try again later.** |
| Provider unavailable/authentication failure | **{Feature} is temporarily unavailable. Please try again later.** |
| Supadata application monthly ceiling (`SUPADATA_MONTHLY_CAP`, default 100) | **Caption retrieval is paused for everyone: the demo’s monthly limit is reached. Try an existing lesson or audio upload.** Direct extraction/cached captions can still succeed without this fallback. |
| MongoDB explicit storage exhaustion | **Sorry, this demo has reached its shared storage capacity. New saves and uploads are paused for everyone.** |
| Database connection pressure | **Your library is temporarily busy. Please try again shortly.** |
| Database unavailable, including unclassified transfer throttling | **Your library is temporarily unavailable. Please try again later.** |
| Blob upload rate limit | **Audio uploads are busy. Please wait a moment and try again.** |
| Blob store suspended/unavailable | **Audio uploads are temporarily unavailable. Please try again later.** Suspension alone does not prove a storage quota. |
| Expired upload authorization | **Your upload session expired. Please select the file again.** |
| Hosting/payment allowance response (402) to an already loaded app | **Sorry, this demo has reached its shared hosting allowance. Access is limited for everyone. Please try again later.** |
| Platform throttling (429) | **The demo is busy. Please wait a moment and try again.** |
| Function/request timeout (504/408) | **This is taking too long. Check whether it completed before trying again.** No automatic retry of mutations. |
| Other hosting/server failure | **Convocab is temporarily unavailable. Please try again later.** |
| Connection failure | **Couldn't connect. Check your connection and try again.** |
| Browser storage full/blocked | **Browser storage is full or blocked. Export your word bank before leaving.** Guest settings also explain exporting before clearing site data. |

AssemblyAI transcribes audio; Gemini performs translation. Quota handling must use the failing interaction, not call transcription a translation failure. MongoDB code 8000 alone is insufficient to identify full storage; the classifier requires an explicit storage-quota signal. Raw database/provider payloads are never returned.

### Account and verification limits

Clerk development account capacity remains 100 accounts. Existing users can still sign in. The full-state app gate and the provider `user_quota_exceeded` override both say:

**All demo account places are taken. Existing users can still sign in. Please continue as a guest.**

Other account messages:

| Condition | Message |
| --- | --- |
| Cannot check capacity | **We couldn't check account availability. Try again shortly, sign in to an existing account, or continue as a guest.** |
| Signup throttled | **Account creation is temporarily busy. Try again later or continue as a guest.** |
| Sign-in API throttled | **Sign-in is busy. Please wait a moment and try again.** |
| Account locked after attempts | **Too many sign-in attempts. Please try again later or continue as a guest.** |
| Daily verification-email recipients exhausted | **The demo's shared daily verification email limit is reached. Try after midnight UTC or continue as a guest.** |
| Monthly verification-email allowance | **The demo's shared monthly verification email allowance is used up. Please continue as a guest.** |
| Monthly SMS allowance, if enabled | **The demo's shared monthly text-message allowance is used up. Use another sign-in method or continue as a guest.** |
| Verification code rate limit | **Too many verification code requests. Please wait before trying again.** |
| Too many code checks | **Too many verification attempts. Please wait before trying again.** |
| Code resend cooldown | **Please wait at least 30 seconds before requesting another code.** |
| Pending unverified identifiers | **Too many verification attempts are pending. Complete one before trying again.** |
| Risk/security restriction | **Sign-in is temporarily restricted. Please try again later or continue as a guest.** |
| Sign-in check cannot load | **The sign-in check could not load. Try another network or continue as a guest.** |

The provider's configured security thresholds and delivery allowances are authoritative; this app does not hard-code them or bypass them. Email daily resets use UTC, unlike application learning quotas, which use Pacific time. Known provider error codes use Clerk's `unstable__errors` localization; this API is experimental. Unexpected/new provider codes may still use provider wording.

### File and input caps

- Signed-in audio: 50 MB and 15 minutes; **File too large. Choose audio up to 50 MB.** / **Choose audio no longer than 15 minutes.**
- Guest audio: 10 MB and 5 minutes; **File too large. Guests can upload audio up to 10 MB.** / **Demo recordings can be up to 5 minutes. Sign in for recordings up to 15 minutes.**
- Background images: 4 MB; **Choose an image under 4 MB.** Image dimensions/formats have separate validation guidance.
- Translation selection: 300 characters; **Selected text must be 300 characters or fewer.** Context: 1,200 characters, with equivalent Sentence context wording.
- Lesson creation: 5–10 saved words; **Choose 5–10 saved words for a lesson.**
- Other bounded text fields use **{Field} must be {limit} characters or fewer.** Oversized API bodies use **This request is too large. Try a smaller selection.**
- Oversized profile images use **This profile image is too large. Choose a smaller image.**

### Boundaries and non-blocking caps

A completely paused/blocked Vercel deployment, DNS failure, blocked Clerk hostname, or Google-hosted OAuth failure can occur before our code runs. Those external pages cannot be replaced by app code. Loaded pages translate failed API responses; a Next page error boundary offers Try again and Back to home. Build limits affect releases, not an already deployed app's interaction messages.

Analytics ingestion has independent best-effort per-process bounds (240 identified events/minute, 1,000 unlinked events/minute, 5,000 active rate entries), a bounded request body/batch, and 90-day retention. Exceeding those silently drops telemetry; it must never obstruct study with a usage popup. Dashboard failures show analytics unavailable; report access stays owner-only.

Library read windows (1,000 words, 50 recordings, 2,000 reviews), paged generated lessons, cache sizes and retention/cleanup windows are retrieval or lifecycle bounds, not provider quota errors. Guest recordings and generated lessons expire with their 24-hour session. Guest words remain in browser storage until the browser/user removes them.

References checked for error handling: [MongoDB storage](https://www.mongodb.com/docs/atlas/reference/faq/storage/), [Clerk frontend errors](https://clerk.com/docs/guides/development/errors/frontend-api), [Clerk localization](https://clerk.com/docs/guides/customizing-clerk/localization), [Vercel function timeout](https://vercel.com/docs/errors/function_invocation_timeout). No live provider quotas were intentionally exhausted during testing.

## Release checkout identity

Vercel authorizes deployments by the Git commit author's linked account. Convocab releases use **Y05h1a** with the GitHub-linked email `196123124+Y05h1a@users.noreply.github.com`, for both author and committer. A local clone does not inherit the source repository's local identity configuration.

Create a release copy using the repository helper:

```powershell
node scripts/create-release-checkout.mjs tmp/release-mobile HEAD
node scripts/create-release-checkout.mjs --verify tmp/release-mobile
git -C tmp/release-mobile show -s --format=fuller HEAD
```

The helper explicitly configures the release identity, preserves the origin remote, and rejects conflicting author/committer environment overrides. Run verification again before committing and pushing, and inspect the newly created commit's author and committer. Existing historical commits are unchanged by checkout configuration. Never change the machine-wide identity just to deploy this project.

