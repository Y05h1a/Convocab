const phrases = [
  { hanzi: '你好', pinyin: 'nǐ hǎo', translation: 'Hello · hi' },
  { hanzi: '一杯茶', pinyin: 'yì bēi chá', translation: 'a cup of tea' },
  { hanzi: '多少钱？', pinyin: 'duō shǎo qián?', translation: 'How much does it cost?' },
];
let currentCard = 0;

const $ = (selector) => document.querySelector(selector);
const toast = (message) => { const el = $('#toast'); el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2200); };

function showView(view) {
  document.querySelectorAll('.view').forEach((el) => el.classList.remove('active-view'));
  $(`#${view}-view`)?.classList.add('active-view');
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.view === view));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderReview() {
  $('#review-list').innerHTML = phrases.map((phrase, index) => `<div class="phrase-row"><div class="phrase-main"><button class="speak" data-speak="${index}" aria-label="Listen to ${phrase.hanzi}">◖</button><div class="phrase-info"><small>${phrase.pinyin}</small><strong>${phrase.hanzi}</strong></div></div><div class="phrase-translation">${phrase.translation}</div></div>`).join('');
  $('#saved-count').textContent = phrases.length;
  $('#review-total').textContent = `${phrases.length} phrase${phrases.length === 1 ? '' : 's'}`;
}

function updateCard() {
  const phrase = phrases[currentCard] || phrases[0];
  $('#card-progress').textContent = `${currentCard + 1} / ${phrases.length}`;
  $('.pinyin').textContent = phrase.pinyin;
  $('.hanzi').textContent = phrase.hanzi;
  $('.translation').textContent = phrase.translation.split(' · ')[0];
  $('#flashcard').classList.remove('flipped');
}

document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => showView(button.dataset.view)));
$('#youtube-button').addEventListener('click', () => { const input = $('#youtube-input'); if (!input.value) { input.focus(); $('#youtube-status').textContent = 'Paste a YouTube URL to continue.'; return; } $('#youtube-status').textContent = 'Ready to build your lesson - transcript import is next.'; toast('Lesson setup started'); });
$('#audio-input').addEventListener('change', (event) => { const file = event.target.files[0]; if (file) $('#audio-status').textContent = `${file.name} selected · ready to transcribe`; });
$('#flashcard').addEventListener('click', () => $('#flashcard').classList.toggle('flipped'));
$('#right-button').addEventListener('click', () => { currentCard = (currentCard + 1) % Math.max(phrases.length, 1); updateCard(); });
$('#wrong-button').addEventListener('click', () => { toast('Added to your practice pile'); currentCard = (currentCard + 1) % Math.max(phrases.length, 1); updateCard(); });
$('#flashcard-settings').addEventListener('click', () => toast('Settings will include deck, count, and prompt options.'));
$('#import-button').addEventListener('click', () => $('#import-input').click());
$('#import-input').addEventListener('change', (event) => { if (event.target.files[0]) toast(`${event.target.files[0].name} ready to import`); });
$('#export-button').addEventListener('click', () => { const file = new Blob([phrases.map((p) => `${p.hanzi}\t${p.pinyin}\t${p.translation}`).join('\n')], { type: 'text/plain' }); const link = document.createElement('a'); link.href = URL.createObjectURL(file); link.download = 'convocab-word-bank.txt'; link.click(); URL.revokeObjectURL(link.href); });
$('#clear-button').addEventListener('click', () => { phrases.splice(0, phrases.length); renderReview(); toast('Word bank cleared'); });
$('#close-popover').addEventListener('click', () => $('#phrase-popover').classList.remove('open'));
$('#save-button').addEventListener('click', () => { $('#phrase-popover').classList.remove('open'); toast('Phrase saved to your word bank'); });
$('#speak-button').addEventListener('click', () => { if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance('你好')); else toast('Text-to-speech is not available in this browser'); });
document.addEventListener('click', (event) => { if (event.target.matches('.speak')) toast('Audio playback will use Mandarin text-to-speech.'); });

renderReview(); updateCard();
