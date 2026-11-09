// Setup (isolated from app dependencies):
// npm install --prefix tmp/transcript-plus-probe --ignore-scripts --no-audit --no-fund youtube-transcript-plus@2.0.3
// Run: node scripts/compare-transcript-plus.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { fetchTranscript, YoutubeTranscriptNotAvailableLanguageError } from 'youtube-transcript';
import { fetchTranscript as fetchPlus, YoutubeTranscriptNotAvailableLanguageError as PlusLanguageError } from '../tmp/transcript-plus-probe/node_modules/youtube-transcript-plus/dist/youtube-transcript-plus.mjs';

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

async function plus(id) {
  const signal = AbortSignal.timeout(12000);
  const responses = new Map();
  const fetcher = async ({url, method, body, headers, lang, userAgent}) => {
    signal.throwIfAborted();
    const key = url + ':' + (body || '');
    let cached = responses.get(key);
    if (!cached) {
      const response = await globalThis.fetch(url, {method,body,headers:{...headers,'User-Agent':userAgent,...(lang ? {'Accept-Language':lang}: {})},signal});
      cached = {text:await response.text(), status:response.status, headers:response.headers};
      responses.set(key,cached);
    }
    return new Response(cached.text,{status:cached.status,headers:cached.headers});
  };
  for(const lang of ['zh-Hans','zh-Hant','zh','zh-TW','zh-CN','cmn']) {
    try {
      const rows=await fetchPlus(id,{lang,signal,retries:0,videoFetch:fetcher,playerFetch:fetcher,transcriptFetch:fetcher});
      if(!rows.length || rows.some(row=>!chinese.test(row.lang ?? ''))) throw new Error('No Chinese captions');
      return {language:rows[0].lang,segments:rows.map(row=>({text:cleanCaption(row.text),start:row.offset,end:row.offset+row.duration}))};
    }catch(error){if(error instanceof PlusLanguageError)continue;throw error;}
  }
  throw new Error('No Chinese captions');
}

const results = [];
for (let round = 1; round <= 2; round++) {
  for (const [channel, videoId] of samples) {
    // Alternate order to reduce systematic first-request/warm-network bias.
    for (const provider of round === 1 ? ['direct', 'plus'] : ['plus', 'direct']) {
      requests = [];
      const result = { round, channel, videoId, provider };
      const start = performance.now();
      try {
        const data = await (provider === 'direct' ? direct(videoId) : plus(videoId));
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
await writeFile(new URL(controls ? '../tmp/transcript-plus-comparison-controls.json' : '../tmp/transcript-plus-comparison.json', import.meta.url), JSON.stringify({
  checkedAt: new Date().toISOString(), versions: { direct: '1.3.1', plus: '2.0.3' },
  timeoutMs: 12000, results,
}, null, 2));
