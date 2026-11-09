# YouTube.js versus the existing extractor

Local evaluation, November 6, 2026. **Recommendation: do not add YouTube.js to the fallback chain based on these results.** No application dependency or import-flow change was made; nothing was deployed.

## Results

Nine videos across four Mandarin-learning channels, two rounds per video, alternating extractor order between rounds. The final comparison uses YouTube.js's full player initialization. Each attempt starts a fresh client with a 12-second network deadline.

| Metric | Existing youtube-transcript 1.3.1 | youtubei.js 18.3.0 |
| --- | ---: | ---: |
| Attempts | 18 | 18 |
| Usable Chinese results | 4 (two distinct videos, twice each) | 0 |
| Median attempt duration, including failures | 681 ms | 1,404 ms |
| Attempt duration range | 119–1,068 ms | 1,145–1,804 ms |
| Successful attempt duration | 214–309 ms | None |

YouTube.js recovered **zero** failures of the existing extractor. Its extra sequential attempt would have added roughly 1.1–1.8 seconds in this fresh-client configuration, with no caption benefit. These are local measurements, not production latency predictions. Reusing a client might reduce initialization time, but was not benchmarked and would not establish that the transcript endpoint works.

The first six videos were the same Mandarin Corner, Easy Mandarin and Taiwan Mandarin Mavis samples used for FreeTranscriptAPI. Neither library returned Chinese captions. Missing captions in an API response does not prove captions are absent in YouTube's browser interface. One exposed only an English automatic track; most lacked a transcript panel in this response.

To strengthen the comparison, three additional Mandarin With Miss Lin videos were selected after YouTube.js exposed `zh-TW` tracks in their metadata:

| Video ID | Existing extractor | YouTube.js |
| --- | --- | --- |
| `I4UujfsHTIc` | 146 Chinese cues, successful twice | Transcript endpoint HTTP 400 twice |
| `S4URAh3L96w` | 175 Chinese cues, successful twice | Transcript endpoint HTTP 400 twice |
| `8pKLK1V03qg` | 108 cues, but English text despite `zh-TW` label | Transcript endpoint HTTP 400 twice |

The third video's text had no Han characters; a short manual excerpt confirmed English, and numeric timing checks passed. The probe rejected it as a usable Chinese result. This is a separate content-validation finding: the existing app currently trusts Chinese language labels and does not perform this Han-text check. No production behavior was changed as part of this test.

## Method and limits

- The probe reads the existing `openSource` and bounded-response functions directly from the app source, retaining its language order, request caching, network restrictions and timeout. It avoids auth, databases and Supadata. Post-fetch pinyin/segment normalization is replaced with basic timing mapping; caption text cleaning uses the app's real helper. Success checks cover nonempty captions, numeric positive durations and Han text, not full playback alignment or every app size limit.
- YouTube.js follows the project's [transcript example](https://github.com/LuanRT/YouTube.js/blob/main/examples/transcript/index.ts): initialize, fetch video info, fetch transcript, select Chinese if available. It uses local session generation and no cookies, account, proxy or paid service. Metadata and transcript endpoints are distinct: successfully listing a Chinese track did not make `getTranscript()` succeed.
- A preliminary run with player retrieval disabled also recovered zero videos. Diagnostic checks showed full player initialization improved playability metadata, so the final comparison restored it. An English control with exposed caption tracks likewise returned HTTP 400 from `getTranscript()` with both configurations. No evidence here isolates IP blocking as the cause.
- This tests the supported transcript method, not a custom extractor built on YouTube.js caption URLs, alternate clients or proof-of-origin tokens. Such approaches would be a separate experiment.
- The positive Chinese controls are traditional, manually supplied tracks. Simplified Chinese and automatic Mandarin success were not established. This small local sample cannot estimate global coverage or long-term reliability.
- No transcript bodies, credentials or signed caption URLs are stored in the [machine-readable results](caption-extractor-comparison.json). Request logs contain host, path and status only.

## Repeat locally

From the repository root, using a Node version with `node:module`'s `stripTypeScriptTypes`:

```powershell
npm install --prefix tmp/youtubejs-probe --ignore-scripts --no-audit --no-fund youtubei.js@18.3.0
node scripts/compare-caption-extractors.mjs
node scripts/compare-caption-extractors.mjs --controls
```

The isolated dependency stays under ignored `tmp/`; the app's `package.json` and lockfile remain unchanged. Results are written to `tmp/caption-comparison.json` and `tmp/caption-comparison-controls.json`. The recorded report combines the final runs. The comparison script is in `scripts/compare-caption-extractors.mjs`.
