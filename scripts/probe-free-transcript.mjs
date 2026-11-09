// Public, anonymous requests only. Does not load app credentials or call Supadata.
// Run: node scripts/probe-free-transcript.mjs > tmp/free-transcript-probe.json
const samples = [
  ['MandarinCorner2', '8EXHCbzYHq0'],
  ['MandarinCorner2', '-PuMbqtnA3g'],
  ['EasyMandarin', 'UqPJ6575ff0'],
  ['EasyMandarin', 'rGdnm7XTpVA'],
  ['TaiwanMandarinMavis', 'KYoOuljprCQ'],
  ['TaiwanMandarinMavis', '8bDDMBGFm_0'],
];
const results = [];
async function probe(path, label) {
  const start = performance.now();
  try {
    const response = await fetch(`https://api.freetranscriptapi.com/v1/${path}`, {
      signal: AbortSignal.timeout(8000), redirect: 'error',
    });
    const body = await response.json();
    const rows = body.transcript;
    const result = {
      label, path, status: response.status, ms: Math.round(performance.now() - start),
      error: body.error?.code, language: body.language,
      cues: Array.isArray(rows) ? rows.length : undefined,
      validMandarin: Array.isArray(rows) && rows.length > 0 &&
        /^(zh|cmn)(-|$)/i.test(body.language ?? '') &&
        rows.every((row, i) => typeof row.text === 'string' &&
          Number.isFinite(row.start) && row.start >= 0 &&
          Number.isFinite(row.duration) && row.duration > 0 &&
          (i === 0 || row.start >= rows[i - 1].start)) &&
        rows.some(row => /\p{Script=Han}/u.test(row.text)),
    };
    results.push(result);
    console.error(`${label}: HTTP ${result.status}, ${result.ms} ms, ${result.cues ?? 0} cues`);
  } catch (error) {
    results.push({ label, path, ms: Math.round(performance.now() - start), error: error.message });
    console.error(`${label}: ${error.message}`);
  }
}
for (const [channel, id] of samples) {
  await probe(`transcript?video_url=${id}&lang=zh&format=json`, `${channel}/${id}`);
}
await probe('health', 'health');
await probe(`languages?video_url=${samples[0][1]}`, 'Mandarin language listing');
await probe(`transcript?video_url=${samples[0][1]}&lang=zh&format=json`, 'Mandarin repeat');
await probe('transcript?video_url=dQw4w9WgXcQ&format=json', 'Documented English control');
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), timeoutMs: 8000,
  mode: 'anonymous', results }, null, 2));
