const input = document.getElementById('search-input');
const button = document.getElementById('search-button');
const suggestionsEl = document.getElementById('suggestions');
const statusEl = document.getElementById('status');
const trendingEl = document.getElementById('trending-list');

let suggestions = [];
let activeIndex = -1;
let debounceTimer = null;

function currentMode() {
  const checked = document.querySelector('input[name="mode"]:checked');
  return checked ? checked.value : 'basic';
}

function setStatus(message, isError) {
  statusEl.textContent = message || '';
  statusEl.classList.toggle('error', !!isError);
}

function hideSuggestions() {
  suggestionsEl.classList.add('hidden');
  suggestionsEl.innerHTML = '';
  activeIndex = -1;
}

function renderSuggestions() {
  if (suggestions.length === 0) {
    hideSuggestions();
    return;
  }

  suggestionsEl.innerHTML = '';
  suggestions.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = index === activeIndex ? 'active' : '';

    const text = document.createElement('span');
    text.textContent = item.query;
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = item.count;

    li.appendChild(text);
    li.appendChild(count);
    li.addEventListener('mousedown', (event) => {
      event.preventDefault();
      input.value = item.query;
      hideSuggestions();
      submitSearch(item.query);
    });
    suggestionsEl.appendChild(li);
  });

  suggestionsEl.classList.remove('hidden');
}

async function fetchSuggestions() {
  const prefix = input.value.trim();
  if (prefix === '') {
    suggestions = [];
    hideSuggestions();
    return;
  }

  try {
    setStatus('Loading suggestions');
    const response = await fetch(`/suggest?q=${encodeURIComponent(prefix)}&mode=${currentMode()}`);
    if (!response.ok) throw new Error('Request failed');
    const data = await response.json();
    suggestions = data.suggestions;
    activeIndex = -1;
    renderSuggestions();
    const node = data.node ? ` (${data.node})` : '';
    setStatus(`Served from ${data.source}${node}`);
  } catch (error) {
    setStatus('Could not load suggestions', true);
    hideSuggestions();
  }
}

async function submitSearch(value) {
  const query = (value !== undefined ? value : input.value).trim();
  if (query === '') return;

  try {
    setStatus('Searching');
    const response = await fetch('/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (!response.ok) throw new Error('Request failed');
    const data = await response.json();
    setStatus(`Response: ${data.message}`);
    hideSuggestions();
    loadTrending();
  } catch (error) {
    setStatus('Search request failed', true);
  }
}

function onKeyDown(event) {
  if (suggestionsEl.classList.contains('hidden')) {
    if (event.key === 'Enter') submitSearch();
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex = Math.min(activeIndex + 1, suggestions.length - 1);
    renderSuggestions();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex = Math.max(activeIndex - 1, 0);
    renderSuggestions();
  } else if (event.key === 'Enter') {
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      const chosen = suggestions[activeIndex].query;
      input.value = chosen;
      submitSearch(chosen);
    } else {
      submitSearch();
    }
  } else if (event.key === 'Escape') {
    hideSuggestions();
  }
}

async function loadTrending() {
  try {
    const response = await fetch(`/trending?mode=${currentMode()}`);
    if (!response.ok) throw new Error('Request failed');
    const data = await response.json();
    trendingEl.innerHTML = '';
    data.trending.forEach((item) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = item.query;
      const value = document.createElement('span');
      value.className = 'count';
      value.textContent = item.score !== undefined ? `score ${item.score}` : item.count;
      li.appendChild(text);
      li.appendChild(value);
      trendingEl.appendChild(li);
    });
  } catch (error) {
    setStatus('Could not load trending searches', true);
  }
}

input.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(fetchSuggestions, 150);
});
input.addEventListener('keydown', onKeyDown);
button.addEventListener('click', () => submitSearch());
document.querySelectorAll('input[name="mode"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    loadTrending();
    if (input.value.trim() !== '') fetchSuggestions();
  });
});

loadTrending();
