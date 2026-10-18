# Convocab

**Turn the Mandarin you hear into vocabulary you can use.**

Convocab is a web app for learning Mandarin through real listening material. Follow a YouTube video's existing captions or transcribe your own recording, translate unfamiliar expressions in context, and build a personal vocabulary collection to review later.

![Convocab's Learn screen in the default Studio Red theme](docs/images/learn.png)

## Learn from your own material

1. **Listen in context.** Import a YouTube link with Chinese captions or upload a recording. Follow timed Traditional or Simplified Chinese text with pinyin and seek back to phrases you want to hear again.
2. **Keep what matters.** Select words or full sentences, review their English meaning, and save them to a word bank. Edit the text, pinyin, translation, and usage labels whenever needed.
3. **Practice what you save.** Review flashcards or generate a lesson from 5–10 saved expressions, tailored to a situation and difficulty level. Saved lessons can be revisited without another generation request.

## Features

- **Two listening sources:** YouTube captions with an optional Supadata fallback, and private audio uploads transcribed by AssemblyAI.
- **Precise playback:** synchronized transcript highlighting, timestamp seeking, and a zoomable amplitude timeline for uploaded recordings.
- **Flexible lookup:** multi-line selection, contextual Gemini translation, editable pinyin, optional pause-on-selection, and a draggable panel that remembers its position in the browser.
- **Personal word banks:** search, edit, move, label, export, and review saved vocabulary. Batch-generate missing usage labels for existing entries.
- **Reusable lessons:** generated scenes, translations, and exercises stored in MongoDB with the user's selected vocabulary and learning context.
- **A personal workspace:** daily, weekly, or monthly saving goals, 17 themes, optional image backdrops, and account-synced preferences.
- **Your preferred script:** switch between 繁體 and 简体 in the top bar. OpenCC converts study text locally without AI requests; the choice syncs with your account or stays in your browser for guests. Original saved text is preserved and remains available in the word editor.
- **Responsive design:** desktop and mobile layouts, with Studio Red as the signed-out default.
- **An introductory home page:** a short visual tour, with sign-in or guest entry into the Learn workspace.
- **Guest trials:** real caption imports and short recording transcription, with browser-only vocabulary and temporary media. See the deployment guide to enable cleanup and guest quotas.
- **Clear playback guidance:** videos that prohibit embedding can be opened on YouTube while their imported transcripts remain available to study.

YouTube caption imports do not use AssemblyAI credits. Translation and generated lessons use Gemini; the optional caption fallback uses Supadata. Reopening stored captions or generated lessons does not regenerate them.

## Try it locally

Install Node.js 24 LTS (the package supports Node 22 or newer). Run these commands **inside the project directory containing `package.json`**:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) for the introduction, then choose **Start learning → Continue without an account**. The workspace is at `/learn`. Without service credentials, use **Help → Explore sample** to try selection, word banks, and flashcards. Demo vocabulary stays in that browser. Real guest imports require configured cloud services and `CRON_SECRET`; imported media and transcripts expire with the 24-hour guest session and are deleted by a daily cleanup job. Signing in does not migrate guest data.

On Windows PowerShell, use `npm.cmd` if PowerShell blocks the `npm.ps1` launcher. For example:

```powershell
Set-Location D:\Software\Convocab
npm.cmd ci
npm.cmd run dev
```

To enable cloud features, copy [`.env.example`](.env.example) to `.env.local` in that same directory and configure the services below. Keep `.env.local` private; it is already excluded by `.gitignore`.

## Technology

| Layer                             | Technology                                            |
| --------------------------------- | ----------------------------------------------------- |
| Application and API               | Next.js App Router, React, TypeScript                 |
| Authentication                    | Clerk                                                 |
| Account data                      | MongoDB Atlas                                         |
| Private audio storage             | Vercel Blob                                           |
| Audio transcription               | AssemblyAI                                            |
| Translation and lesson generation | Google Gemini                                         |
| YouTube captions                  | `youtube-transcript`, with optional Supadata fallback |
| Mandarin text                     | OpenCC and `pinyin-pro`                               |
| Hosting                           | Vercel                                                |

## Setup and deployment

- **[Vercel deployment guide](docs/deployment.md):** Git preparation, exact environment variables, Clerk test versus production configuration, Atlas access, private Blob, and replacing the Cloudflare tunnel.
- **[Development and feature guide](docs/development.md):** service setup, local tunnels, detailed feature behavior, limits, and troubleshooting.
- **[Environment template](.env.example):** variable names and safe example values; no credentials.
- **[Product requirements](output/pdf/Convocab_Product_Requirements.pdf):** original planning document; some planned capabilities are outside the implemented MVP.

The hosted app runs independently of your computer. A Cloudflare tunnel is only needed when testing local audio-provider access. Environment variables are configured separately in Vercel; `.env.local` is not uploaded through Git.

## Development checks

```sh
npm run typecheck
npm test
npm run build
```

For browser tests, install Playwright's Chromium browser with `npx playwright install chromium`, then run `npm run test:e2e`. Alternatively, set `PLAYWRIGHT_CHANNEL=msedge` to use installed Microsoft Edge. Tests cover the demo and application behavior; real provider credentials and deployment networking require a configured end-to-end check.

## Current scope

Convocab is an MVP focused on Mandarin listening and vocabulary practice. Uploaded recordings support MP3, WAV, and M4A, up to **30 minutes and 50 MB**. YouTube imports require an available Chinese caption track; videos without captions are not transcribed automatically. Speech pronunciation uses the device's installed voices.

Live transcription, spoken AI conversation, social sharing, spaced repetition, and billing are not implemented. AI-generated language can need correction. Provider usage quotas apply across the accounts behind the configured keys; per-user app limits do not guarantee an account-wide spending cap. Automatic audio retention cleanup and account-wide deletion remain release follow-ups.

## Project structure

```text
src/app/         Pages, styles, and API routes
src/components/ Workspace and reusable interface components
src/lib/        Validation, persistence, media access, and service adapters
tests/          Unit, API, and browser tests
docs/           Deployment and development guides
legacy/         Original browser-only prototype
output/pdf/     Planning document
```
