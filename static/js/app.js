/**
 * BigQuery Release Notes Viewer — Frontend Logic
 */

/* ─── State ─────────────────────────────────────────────── */
let allReleases = [];
let activeFilter = 'all';
let expandedCards = new Set();
let selectedCardId = null;

/* ─── DOM refs ───────────────────────────────────────────── */
const refreshBtn      = document.getElementById('refresh-btn');
const spinnerIcon     = document.getElementById('spinner-icon');
const refreshLabel    = document.getElementById('refresh-label');
const statsLabel      = document.getElementById('stats-label');
const lastRefreshed   = document.getElementById('last-refreshed');
const filterChips     = document.getElementById('filter-chips');
const releasesGrid    = document.getElementById('releases-grid');
const loadingState    = document.getElementById('loading-state');
const errorState      = document.getElementById('error-state');
const errorMessage    = document.getElementById('error-message');
const emptyState      = document.getElementById('empty-state');

// Modal
const modalBackdrop   = document.getElementById('modal-backdrop');
const tweetTextarea   = document.getElementById('tweet-text');
const tweetChars      = document.getElementById('tweet-chars');
const confirmTweetBtn = document.getElementById('confirm-tweet');
const cancelTweetBtn  = document.getElementById('cancel-tweet');
const modalCloseBtn   = document.getElementById('modal-close');

/* ─── Bootstrap ──────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  fetchReleases();
  bindModalEvents();
  bindRefreshButton();
});

/* ─── Refresh Button ─────────────────────────────────────── */
function bindRefreshButton() {
  refreshBtn.addEventListener('click', fetchReleases);
}

/* ─── Fetch Releases ─────────────────────────────────────── */
async function fetchReleases() {
  showState('loading');
  setRefreshSpinning(true);

  try {
    const res = await fetch('/api/releases');
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    allReleases = data.releases || [];

    if (allReleases.length === 0) {
      showState('empty');
      statsLabel.textContent = '0 releases';
      return;
    }

    buildFilterChips();
    renderGrid(activeFilter);
    statsLabel.textContent = `${allReleases.length} releases`;
    lastRefreshed.textContent = `Last refreshed: ${formatDatetime(data.fetched_at)}`;
    showState('grid');

  } catch (err) {
    console.error('Fetch error:', err);
    errorMessage.textContent = `Failed to load: ${err.message}`;
    showState('error');
    statsLabel.textContent = 'Unavailable';
  } finally {
    setRefreshSpinning(false);
  }
}

/* ─── State Visibility ───────────────────────────────────── */
function showState(state) {
  loadingState.hidden = state !== 'loading';
  errorState.hidden   = state !== 'error';
  emptyState.hidden   = state !== 'empty';
  releasesGrid.hidden = state !== 'grid';
  document.getElementById('filter-bar').hidden   = state !== 'grid';
}

/* ─── Spinner ────────────────────────────────────────────── */
function setRefreshSpinning(on) {
  refreshBtn.disabled = on;
  refreshBtn.classList.toggle('spinning', on);
  refreshLabel.textContent = on ? 'Refreshing…' : 'Refresh';
}

/* ─── Filter Chips ───────────────────────────────────────── */
function buildFilterChips() {
  const categories = ['all', ...new Set(allReleases.map(r => r.category))];
  filterChips.innerHTML = '';

  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (cat === activeFilter ? ' chip-active' : '');
    btn.dataset.filter = cat;
    btn.setAttribute('aria-pressed', cat === activeFilter ? 'true' : 'false');
    btn.textContent = cat === 'all'
      ? `All (${allReleases.length})`
      : `${cat} (${allReleases.filter(r => r.category === cat).length})`;

    btn.addEventListener('click', () => {
      activeFilter = cat;
      filterChips.querySelectorAll('.chip').forEach(c => {
        c.classList.remove('chip-active');
        c.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('chip-active');
      btn.setAttribute('aria-pressed', 'true');
      renderGrid(cat);
    });

    filterChips.appendChild(btn);
  });
}

/* ─── Render Grid ────────────────────────────────────────── */
function renderGrid(filter) {
  const filtered = filter === 'all'
    ? allReleases
    : allReleases.filter(r => r.category === filter);

  releasesGrid.innerHTML = '';
  expandedCards.clear();

  if (filtered.length === 0) {
    releasesGrid.innerHTML = `<p style="color: var(--color-text-muted); padding: 2rem 0;">No results for "${filter}".</p>`;
    return;
  }

  filtered.forEach((release, idx) => {
    const card = buildCard(release, idx);
    releasesGrid.appendChild(card);
  });
}

/* ─── Build Card ─────────────────────────────────────────── */
function buildCard(release, animIdx) {
  const card = document.createElement('article');
  card.className = 'release-card' + (release.id === selectedCardId ? ' selected' : '');
  card.dataset.id = release.id;
  card.style.animationDelay = `${Math.min(animIdx * 40, 400)}ms`;
  card.setAttribute('aria-label', `Release note: ${release.title}`);

  const pubDate = formatDate(release.published);
  const pubFull = formatDatetime(release.published);

  // Detect if summary is long (to show read-more)
  const isLong = release.summary_html.length > 400;
  const isExpanded = expandedCards.has(release.id);
  const collapsedClass = isLong && !isExpanded ? ' collapsed' : '';

  card.innerHTML = `
    <div class="card-header">
      <div class="card-meta">
        <div class="card-badges">
          <span class="badge badge-${release.category}">${release.category}</span>
        </div>
        <time class="card-date" datetime="${release.published}" title="${pubFull}">${pubDate}</time>
      </div>
    </div>

    <h2 class="card-title">${escapeHtml(release.title)}</h2>

    <div class="card-summary${collapsedClass}" id="summary-${sanitizeId(release.id)}">
      ${release.summary_html || '<p>No details available.</p>'}
    </div>
    ${isLong ? `<button class="read-more-btn" data-id="${sanitizeId(release.id)}" aria-expanded="${isExpanded}">
      ${isExpanded ? '↑ Show less' : '↓ Read more'}
    </button>` : ''}

    <div class="card-footer">
      ${release.link
        ? `<a class="card-link" href="${release.link}" target="_blank" rel="noopener noreferrer" aria-label="View on Google Cloud docs">
             <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
             View on Docs
           </a>`
        : '<span></span>'
      }
      <div class="card-actions">
        <button class="btn-tweet-card" data-id="${release.id}" aria-label="Share this release on Twitter">
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
          </svg>
          Tweet
        </button>
      </div>
    </div>
  `;

  // Read-more toggle
  const readMoreBtn = card.querySelector('.read-more-btn');
  if (readMoreBtn) {
    readMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const summaryEl = document.getElementById(`summary-${sanitizeId(release.id)}`);
      const expanded = expandedCards.has(release.id);
      if (expanded) {
        expandedCards.delete(release.id);
        summaryEl.classList.add('collapsed');
        readMoreBtn.textContent = '↓ Read more';
        readMoreBtn.setAttribute('aria-expanded', 'false');
      } else {
        expandedCards.add(release.id);
        summaryEl.classList.remove('collapsed');
        readMoreBtn.textContent = '↑ Show less';
        readMoreBtn.setAttribute('aria-expanded', 'true');
      }
    });
  }

  // Tweet button
  const tweetBtn = card.querySelector('.btn-tweet-card');
  tweetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openTweetModal(release);
  });

  // Card selection highlight
  card.addEventListener('click', () => {
    document.querySelectorAll('.release-card').forEach(c => c.classList.remove('selected'));
    if (selectedCardId === release.id) {
      selectedCardId = null;
    } else {
      selectedCardId = release.id;
      card.classList.add('selected');
    }
  });

  return card;
}

/* ─── Tweet Modal ────────────────────────────────────────── */
function openTweetModal(release) {
  const tweetText = composeTweetText(release);
  tweetTextarea.value = tweetText;
  updateCharCount();
  modalBackdrop.hidden = false;
  tweetTextarea.focus();

  confirmTweetBtn.onclick = () => postTweet();
}

function composeTweetText(release) {
  const title = release.title;
  const summary = release.summary_plain.substring(0, 150).trimEnd();
  const link = release.link || 'https://cloud.google.com/bigquery/docs/release-notes';
  const tags = '#BigQuery #GoogleCloud';

  // Build tweet, respecting the 280-char limit
  let tweet = `${title}\n\n${summary}…\n\n${link}\n\n${tags}`;
  if (tweet.length > 280) {
    const overflow = tweet.length - 280;
    const trimmedSummary = summary.substring(0, Math.max(0, summary.length - overflow - 1)).trimEnd();
    tweet = `${title}\n\n${trimmedSummary}…\n\n${link}\n\n${tags}`;
  }
  return tweet.substring(0, 280);
}

function postTweet() {
  const text = tweetTextarea.value.trim();
  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  closeModal();
}

function bindModalEvents() {
  modalCloseBtn.addEventListener('click', closeModal);
  cancelTweetBtn.addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  tweetTextarea.addEventListener('input', updateCharCount);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalBackdrop.hidden) closeModal();
  });
}

function closeModal() {
  modalBackdrop.hidden = true;
}

function updateCharCount() {
  const len = tweetTextarea.value.length;
  tweetChars.textContent = `${len} / 280`;
  tweetChars.className = 'tweet-chars';
  if (len > 260) tweetChars.classList.add('warning');
  if (len > 280) tweetChars.classList.add('over');
}

/* ─── Helpers ────────────────────────────────────────────── */
function formatDate(isoStr) {
  if (!isoStr) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(isoStr));
  } catch { return isoStr; }
}

function formatDatetime(isoStr) {
  if (!isoStr) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    }).format(new Date(isoStr));
  } catch { return isoStr; }
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function sanitizeId(id) {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}
