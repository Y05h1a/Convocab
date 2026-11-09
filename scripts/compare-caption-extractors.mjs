// Setup (isolated from app dependencies):
// npm install --prefix tmp/youtubejs-probe --ignore-scripts --no-audit --no-fund youtubei.js@18.3.0
// Run: node scripts/compare-caption-extractors.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { fetchTranscript, YoutubeTranscriptNotAvailableLanguageError } from 'youtube-transcript';
import { Innertube } from '../tmp/youtubejs-probe/node_modules/youtubei.js/dist/src/platform/node.js';

const controls = process.argv.includes('--controls');
const samples = controls ? [
  ['MandarinWithMissLin', 'I4UujfsHTIc'],
  ['MandarinWithMissLin', 'S4URAh3L96w'],
  ['MandarinWithMissLin', '8pKLK1V03qg'],
] : [
  ['MandarinCorner2', '8EXHCbzYHq0'], ['MandarinCorner2', '-PuMbqtnA3g'],
  ['EasyMandarin', 'UqPJ6575ff0'], ['EasyMandarin', 'rGdnm7XTpVA'],
  ['TaiwanMandarinMavis', 'KYoOuljprCQ'], ['TaiwanMandarinMavis', '8bDDMBGFm_0'],
];
const chinese = /^(zh|cmn)(-|$)/i;
const source = await readFile(new URL('../src/lib/youtube-captions.ts', import.meta.url), 'utf8');
const from = source.indexOf('async function boundedText(');
const to = source.indexOf('\nasync function supadata(');
if (from < 0 || to <= from) throw new Error('Extractor source boundaries changed');
// Execute the actual existing network/language/timeout code, without importing
// app auth/database code. Replace only post-fetch Mandarin/pinyin normalization.
const directCode = stripTypeScriptTypes(source.slice(from, to));
const helpers = await readFile(new URL('../src/lib/youtube.ts', import.meta.url), 'utf8');
const cleanCode = helpers.slice(helpers.indexOf('export function cleanCaption('), helpers.indexOf('// Accept SRT'));
const cleanCaption = new Function(`${stripTypeScriptTypes(cleanCode).replace('export ', '')}; return cleanCaption;`)();
const nativeFetch = globalThis.fetch;
let requests;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const response = await nativeFetch(input, init);
  requests.push({ host: url.hostname, path: url.pathname, status: response.status });
  return response;
};
const direct = new Function('fetchTranscript', 'YoutubeTranscriptNotAvailableLanguageError',
  'chinese', 'captionSegments', `${directCode}; return openSource;`)(
  fetchTranscript, YoutubeTranscriptNotAvailableLanguageError, chinese,
  (rows, divisor) => rows.map(row => ({ text: cleanCaption(row.text), start: row.offset / divisor,
    end: (row.offset + row.duration) / divisor })));

async function youtubejs(id, details) {
  const signal = AbortSignal.timeout(12000);
  const yt = await Innertube.create({ generate_session_locally: true,
    retrieve_player: true, lang: 'en',
    fetch: (input, init) => globalThis.fetch(input, { ...init, signal }),
  });
  details.stage = 'video-info';
  const info = await yt.getInfo(id);
  details.title = info.basic_info?.title;
  details.playability = info.playability_status?.status;
  details.tracks = info.captions?.caption_tracks?.map(t => ({ language: t.language_code, kind: t.kind }));
  details.stage = 'transcript';
  let transcript = await info.getTranscript();
  const language = transcript.languages.find(lang => /Chinese|Mandarin|中文|普通话|國語|汉语|漢語/i.test(lang));
  if (!language) throw new Error('No Chinese transcript language available');
  transcript = await transcript.selectLanguage(language);
  return { language: transcript.selectedLanguage,
    segments: (transcript.transcript?.content?.body?.initial_segments ?? [])
      .filter(row => row.snippet)
      .map(row => ({ text: row.snippet.toString(), start: Number(row.start_ms) / 1000,
        end: Number(row.end_ms) / 1000 })) };
}

const results = [];
for (let round = 1; round <= 2; round++) {
  for (const [channel, videoId] of samples) {
    // Alternate order to reduce systematic first-request/warm-network bias.
    for (const provider of round === 1 ? ['direct', 'youtubejs'] : ['youtubejs', 'direct']) {
      requests = [];
      const result = { round, channel, videoId, provider };
      const start = performance.now();
      try {
        const data = await (provider === 'direct' ? direct(videoId) : youtubejs(videoId, result));
        result.language = data.language;
        result.cues = data.segments.length;
        result.success = data.segments.length > 0 && data.segments.every(row =>
          Number.isFinite(row.start) && row.start >= 0 && Number.isFinite(row.end) && row.end > row.start) &&
          data.segments.some(row => /\p{Script=Han}/u.test(row.text));
        if (!result.success) result.error = !data.segments.length ? 'Empty captions' :
          !data.segments.some(row => /\p{Script=Han}/u.test(row.text)) ? 'No Han text in returned captions' : 'Invalid timing';
      } catch (error) {
        result.success = false;
        result.error = String(error.message).split('\n')[0].slice(0, 240);
      }
      result.ms = Math.round(performance.now() - start);
      result.requests = requests;
      results.push(result);
      console.log(JSON.stringify(result));
    }
  }
}
await writeFile(new URL(controls ? '../tmp/caption-comparison-controls.json' : '../tmp/caption-comparison.json', import.meta.url), JSON.stringify({
  checkedAt: new Date().toISOString(), versions: { direct: '1.3.1', youtubejs: '18.3.0' },
  timeoutMs: 12000, retrievePlayer: true, results,
}, null, 2));
