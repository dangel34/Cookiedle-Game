const CELL_LABELS = ['Cookie', 'Primary', 'Secondary', 'Rarity', 'Type', 'Position'];

function announce(msg) {
  const el = document.getElementById('srAnnounce');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => {
    el.textContent = msg;
  });
}

// ─────────────────────────────────────────
// STATE
// ─────────────────────────────────────────
let token = null;
let progressToken = null;
let guesses = [];
let won = false;
let round = 1;
let solved = 0;
let hintUsed = false;
let hintTrait = null;
let hintValue = null;
let activeSuggestion = -1;

// ─────────────────────────────────────────
// DOM REFS
// ─────────────────────────────────────────
const input = document.getElementById('guessInput');
const suggestBox = document.getElementById('suggestions');
const submitBtn = document.getElementById('submitBtn');
const historyEl = document.getElementById('guessHistory');
const metaEl = document.getElementById('guessMeta');
const alreadyEl = document.getElementById('alreadyGuessed');
const hintSection = document.getElementById('hintSection');
const hintBtn = document.getElementById('hintBtn');
const hintPicker = document.getElementById('hintPicker');
const hintReveal = document.getElementById('hintReveal');
const victoryEl = document.getElementById('victoryBanner');
const vicCountEl = document.getElementById('vicCount');
const vicNameEl = document.getElementById('vicName');
const vicSkillEl = document.getElementById('vicSkill');
const vicSolvedEl = document.getElementById('vicSolved');
const newCookieBtn = document.getElementById('newCookieBtn');
const roundNumEl = document.getElementById('roundNum');
const solvedNumEl = document.getElementById('solvedNum');

// Bind suggestion box to its input for shared autocomplete
bindSuggestionBox(input, suggestBox);

// ─────────────────────────────────────────
// AUTOCOMPLETE - event listeners
// ─────────────────────────────────────────
input.addEventListener('input', () => {
  activeSuggestion = -1;
  alreadyEl.textContent = '';
  buildSuggestions(input.value.trim(), guesses, suggestBox);
});

input.addEventListener('keydown', (e) => {
  const items = suggestBox.querySelectorAll('.suggestion-item');
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeSuggestion = Math.min(activeSuggestion + 1, items.length - 1);
    updateActiveSugg(items, activeSuggestion, input);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeSuggestion = Math.max(activeSuggestion - 1, -1);
    updateActiveSugg(items, activeSuggestion, input);
  } else if (e.key === 'Enter') {
    if (activeSuggestion >= 0 && items[activeSuggestion]) {
      e.preventDefault();
      selectSuggestion(items[activeSuggestion].textContent, input, suggestBox);
    } else {
      submitGuess();
    }
  } else if (e.key === 'Escape') {
    hideSuggestions(suggestBox);
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.input-wrap')) hideSuggestions(suggestBox);
});

// ─────────────────────────────────────────
// GUESS
// ─────────────────────────────────────────
submitBtn.addEventListener('click', submitGuess);

async function submitGuess() {
  if (won || !token) return;
  const raw = input.value.trim();
  if (!raw) return;

  const cookie = COOKIES.find((c) => c.cookie_name.toLowerCase() === raw.toLowerCase());
  if (!cookie) {
    showToast('Cookie not found - check your spelling!');
    return;
  }
  if (guesses.includes(cookie.cookie_name)) {
    alreadyEl.textContent = `Already guessed ${cookie.cookie_name}!`;
    return;
  }

  input.disabled = true;
  submitBtn.disabled = true;
  alreadyEl.textContent = '';

  let data;
  try {
    const res = await fetch(`${WORKER_URL}/unlimited/guess`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        progress_token: progressToken,
        guess: cookie.cookie_name,
      }),
    });
    data = await res.json();
  } catch {
    showToast('Connection error - please try again.');
    input.disabled = false;
    submitBtn.disabled = false;
    return;
  }

  if (data.error) {
    if (/expired|progress token/i.test(data.error)) {
      showToast('Session expired - starting a fresh round...');
      await startNewRound();
      return;
    } else {
      showToast(data.error);
    }
    input.disabled = false;
    submitBtn.disabled = false;
    return;
  }
  if (data.progress_token) progressToken = data.progress_token;

  const traitResults = [
    { label: 'Cookie', value: cookie.cookie_name, result: 'name' },
    { label: 'Primary', value: cookie.primary_color, result: data.primary_color },
    { label: 'Secondary', value: cookie.secondary_color, result: data.secondary_color },
    { label: 'Rarity', value: cookie.rarity, result: data.rarity },
    { label: 'Type', value: cookie.type, result: data.type },
    { label: 'Position', value: cookie.position, result: data.position },
  ];

  guesses.push(cookie.cookie_name);
  input.value = '';
  hideSuggestions(suggestBox);
  addGuessRow(traitResults, true);
  const summary = traitResults
    .slice(1)
    .map((t) => `${t.label} ${t.value} ${t.result === 'partial' ? 'close' : t.result}`)
    .join(', ');
  announce(`Guessed ${cookie.cookie_name}: ${summary}`);
  updateMeta();
  updateHint();

  if (data.correct) {
    won = true;
    solved++;
    solvedNumEl.textContent = solved;
    input.disabled = true;
    submitBtn.disabled = true;
    setTimeout(() => showVictory(data), 6 * 700 + 400);
  } else {
    input.disabled = false;
    submitBtn.disabled = false;
  }
}

function addGuessRow(traitResults, animate) {
  const row = document.createElement('div');
  row.className = 'guess-row';
  traitResults.forEach((trait, i) => {
    const cell = document.createElement('div');
    cell.className = `cell cell-${trait.result}`;
    cell.textContent = trait.value;
    const label = trait.label ?? CELL_LABELS[i] ?? '';
    const resultWord = trait.result === 'partial' ? 'close' : trait.result;
    const resultText = trait.result === 'name' ? '' : ` - ${resultWord}`;
    cell.setAttribute('aria-label', `${label}: ${trait.value}${resultText}`);
    if (animate) setTimeout(() => cell.classList.add('revealed'), i * 700);
    else cell.classList.add('instant');
    row.appendChild(cell);
  });
  historyEl.prepend(row);
}

// ─────────────────────────────────────────
// META & HINT
// ─────────────────────────────────────────
function wrongCount() {
  return won ? guesses.length - 1 : guesses.length;
}

function updateMeta() {
  if (!guesses.length) {
    metaEl.textContent = '';
    return;
  }
  metaEl.textContent = guesses.length === 1 ? '1 guess so far' : `${guesses.length} guesses so far`;
}

function updateHint() {
  if (won) {
    hintSection.classList.remove('show');
    return;
  }
  hintSection.classList.toggle('show', wrongCount() >= 5);
  if (hintUsed && hintTrait && hintValue) {
    hintBtn.style.display = 'none';
    hintPicker.classList.remove('show');
    hintReveal.textContent = `💡 ${TRAIT_LABELS[hintTrait]}: ${hintValue}`;
    hintReveal.classList.add('show');
  } else {
    hintBtn.style.display = '';
    hintBtn.disabled = false;
  }
}

hintBtn.addEventListener('click', () => {
  if (hintUsed) return;
  hintBtn.disabled = true;
  hintPicker.classList.add('show');
});

hintPicker.querySelectorAll('.hint-choice').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const trait = btn.dataset.trait;
    let value;
    try {
      const res = await fetch(`${WORKER_URL}/unlimited/hint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, progress_token: progressToken, trait }),
      });
      const data = await res.json();
      if (data.error) {
        showToast(data.error);
        hintBtn.disabled = false;
        return;
      }
      value = data.value;
      if (data.progress_token) progressToken = data.progress_token;
    } catch {
      showToast('Could not fetch hint - please try again.');
      hintBtn.disabled = false;
      return;
    }
    hintUsed = true;
    hintTrait = trait;
    hintValue = value;
    hintBtn.style.display = 'none';
    hintPicker.classList.remove('show');
    hintReveal.textContent = `💡 ${TRAIT_LABELS[trait]}: ${value}`;
    hintReveal.classList.add('show');
  });
});

// ─────────────────────────────────────────
// VICTORY
// ─────────────────────────────────────────
function showVictory(data) {
  vicCountEl.textContent =
    guesses.length === 1 ? 'Got it in just 1 guess!' : `Got it in ${guesses.length} guesses!`;
  vicNameEl.textContent = `🍪 ${data.cookie_name}`;
  vicSkillEl.textContent = '';
  if (data.skill_name) {
    const skillSpan = document.createElement('span');
    skillSpan.textContent = data.skill_name;
    const cdSpan = document.createElement('span');
    cdSpan.textContent = `${data.skill_cooldown}s`;
    vicSkillEl.append('Skill: ', skillSpan, ' · Cooldown: ', cdSpan);
  }
  vicSolvedEl.textContent = solved;
  const victoryImg = document.getElementById('victoryImg');
  victoryImg.src = cookieImgSrc(data.cookie_name);
  victoryImg.alt = data.cookie_name;
  victoryImg.style.animation = '';
  victoryImg.style.display = '';
  victoryEl.classList.add('show');
  const guessCount =
    guesses.length === 1 ? 'Got it in 1 guess!' : `Got it in ${guesses.length} guesses!`;
  announce(`Correct! The cookie was ${data.cookie_name}. ${guessCount}`);
}

newCookieBtn.addEventListener('click', startNewRound);

async function startNewRound() {
  guesses = [];
  won = false;
  hintUsed = false;
  hintTrait = null;
  hintValue = null;
  token = null;
  progressToken = null;
  round++;

  historyEl.innerHTML = '';
  metaEl.textContent = '';
  alreadyEl.textContent = '';
  hintSection.classList.remove('show');
  hintBtn.style.display = '';
  hintBtn.disabled = false;
  hintPicker.classList.remove('show');
  hintReveal.classList.remove('show');
  hintReveal.textContent = '';
  victoryEl.classList.remove('show');
  victoryEl.style.animation = '';
  const victoryImg = document.getElementById('victoryImg');
  victoryImg.style.display = 'none';
  victoryImg.src = '';
  roundNumEl.textContent = round;

  input.disabled = true;
  submitBtn.disabled = true;
  input.placeholder = 'Loading...';

  const ok = await fetchNewToken();
  input.placeholder = ok ? 'Type a cookie name...' : 'Adjust filters and try again...';
  if (!ok) return;

  input.disabled = false;
  submitBtn.disabled = false;
  input.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─────────────────────────────────────────
// TOKEN FETCH
// ─────────────────────────────────────────
const filterRarityEl = document.getElementById('filterRarity');
const filterTypeEl = document.getElementById('filterType');
const filterNoteEl = document.getElementById('filterNote');

[filterRarityEl, filterTypeEl].forEach((sel) => {
  sel.addEventListener('change', () => {
    const active = filterRarityEl.value || filterTypeEl.value;
    filterNoteEl.textContent = active && !won ? '(applies next round)' : '';
    if (!token && !won && COOKIES.length) retryRoundToken();
  });
});

// Retry after a failed fetch (e.g. filters matched nothing) without bumping the round counter.
async function retryRoundToken() {
  input.placeholder = 'Loading...';
  const ok = await fetchNewToken();
  input.placeholder = ok ? 'Type a cookie name...' : 'Adjust filters and try again...';
  if (!ok) return;
  input.disabled = false;
  submitBtn.disabled = false;
  input.focus();
}

async function fetchNewToken() {
  const params = new URLSearchParams();
  if (filterRarityEl.value) params.set('rarity', filterRarityEl.value);
  if (filterTypeEl.value) params.set('type', filterTypeEl.value);
  const qs = params.toString() ? `?${params}` : '';
  try {
    const res = await fetch(`${WORKER_URL}/unlimited/new${qs}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(
        err.error || (res.status === 429 ? 'Too many requests - slow down.' : 'Server error.')
      );
      return false;
    }
    const data = await res.json();
    if (!data.token) {
      showToast('Could not load a new cookie - please try again.');
      return false;
    }
    token = data.token;
    progressToken = data.progress_token || null;
    filterNoteEl.textContent = '';
    return true;
  } catch {
    showToast('Could not load a new cookie - please refresh.');
    return false;
  }
}

// ─────────────────────────────────────────
// INIT
// ─────────────────────────────────────────
async function init() {
  input.placeholder = 'Loading cookies...';

  try {
    const res = await fetch(`${WORKER_URL}/roster`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    COOKIES.splice(0, COOKIES.length, ...(await res.json()));
  } catch {
    showToast('Could not load cookies - please refresh.');
    return;
  }

  const ok = await fetchNewToken();
  input.placeholder = ok ? 'Type a cookie name...' : 'Could not load - please refresh.';
  if (!ok) return;

  input.disabled = false;
  submitBtn.disabled = false;
  input.focus();
}

init();
