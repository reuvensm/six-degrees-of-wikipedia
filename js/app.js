/**
 * Six Degrees of Wikipedia — Main UI Controller
 */

import { WikiApiClient } from './wikiApi.js';
import { BfsEngine } from './bfsEngine.js';
import { STRINGS, EXAMPLES, buildInsights, formatCompact, formatDuration, esc } from './i18n.js';
import { renderPathGraph } from './graphView.js';

const HISTORY_KEY = 'six_degrees_wiki_history_v1';
const THEME_KEY = 'six_degrees_wiki_theme_v1';
const LANG_KEY = 'six_degrees_wiki_lang_v1';
const PAGE_SIZE = 30;

// Application State
const state = {
  lang: localStorage.getItem(LANG_KEY) || 'en',
  theme: localStorage.getItem(THEME_KEY) || 'dark',
  searching: false,
  abortController: null,
  currentResult: null,
  activeNodeFilter: null,
  textFilter: '',
  visiblePathsLimit: PAGE_SIZE,
  resolvedSource: null,
  resolvedTarget: null,
  history: loadHistory(),
};

const api = new WikiApiClient(state.lang);
const engine = new BfsEngine(api);

// DOM References
const $ = (id) => document.getElementById(id);

const els = {
  html: document.documentElement,
  wikiEditionBadge: $('wikiEditionBadge'),
  langButtons: document.querySelectorAll('.lang-btn'),
  themeToggle: $('themeToggle'),
  historyBtn: $('historyBtn'),
  historyPopover: $('historyPopover'),
  historyList: $('historyList'),
  clearHistoryBtn: $('clearHistoryBtn'),

  searchForm: $('searchForm'),
  sourceInput: $('sourceInput'),
  targetInput: $('targetInput'),
  sourceSuggestions: $('sourceSuggestions'),
  targetSuggestions: $('targetSuggestions'),
  sourcePreview: $('sourcePreview'),
  targetPreview: $('targetPreview'),
  swapBtn: $('swapBtn'),
  randomSourceBtn: $('randomSourceBtn'),
  randomTargetBtn: $('randomTargetBtn'),
  searchBtn: $('searchBtn'),
  randomPairBtn: $('randomPairBtn'),
  randomPairLabel: $('randomPairLabel'),
  exampleChips: $('exampleChips'),

  errorBanner: $('errorBanner'),
  progressSection: $('progressSection'),
  progressPhase: $('progressPhase'),
  progressBarFill: $('progressBarFill'),
  cancelBtn: $('cancelBtn'),
  telElapsed: $('telElapsed'),
  telForward: $('telForward'),
  telBackward: $('telBackward'),
  telPages: $('telPages'),
  telLinks: $('telLinks'),
  telApi: $('telApi'),

  resultsSection: $('resultsSection'),
  specialStateCard: $('specialStateCard'),
  mainResultsContent: $('mainResultsContent'),
  kpiGrid: $('kpiGrid'),
  insightsList: $('insightsList'),
  truncatedNote: $('truncatedNote'),

  graphCard: $('graphCard'),
  graphContainer: $('graphContainer'),
  graphTooltip: $('graphTooltip'),
  graphFootnote: $('graphFootnote'),

  centralityList: $('centralityList'),
  hopSummaryGrid: $('hopSummaryGrid'),
  hopBreakdown: $('hopBreakdown'),

  pathsCountSubtitle: $('pathsCountSubtitle'),
  activeNodeChip: $('activeNodeChip'),
  activeNodeChipText: $('activeNodeChipText'),
  clearNodeFilterBtn: $('clearNodeFilterBtn'),
  pathFilterInput: $('pathFilterInput'),
  copyBestBtn: $('copyBestBtn'),
  copyBestLabel: $('copyBestLabel'),
  pathsList: $('pathsList'),
  pathsFooter: $('pathsFooter'),
  showMorePathsBtn: $('showMorePathsBtn'),
};

function t() {
  return STRINGS[state.lang] || STRINGS.en;
}

// ============================================================================
// Initialization
// ============================================================================
function init() {
  applyTheme(state.theme);
  applyLanguage(state.lang, { clearInputs: false });

  setupAutocomplete(els.sourceInput, els.sourceSuggestions, (item) => {
    els.sourceInput.value = item.title;
    state.resolvedSource = { ...item, exists: true };
    renderArticlePreview(els.sourcePreview, state.resolvedSource);
    els.targetInput.focus();
  });

  setupAutocomplete(els.targetInput, els.targetSuggestions, (item) => {
    els.targetInput.value = item.title;
    state.resolvedTarget = { ...item, exists: true };
    renderArticlePreview(els.targetPreview, state.resolvedTarget);
  });

  els.sourceInput.addEventListener('input', () => {
    state.resolvedSource = null;
    els.sourcePreview.hidden = true;
  });
  els.targetInput.addEventListener('input', () => {
    state.resolvedTarget = null;
    els.targetPreview.hidden = true;
  });

  // Language switch
  els.langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.dataset.lang;
      if (nextLang !== state.lang) {
        if (state.searching) cancelSearch();
        applyLanguage(nextLang, { clearInputs: true });
      }
    });
  });

  // Theme switch
  els.themeToggle.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  // Swap source & target
  els.swapBtn.addEventListener('click', () => {
    const tmpVal = els.sourceInput.value;
    els.sourceInput.value = els.targetInput.value;
    els.targetInput.value = tmpVal;

    const tmpRes = state.resolvedSource;
    state.resolvedSource = state.resolvedTarget;
    state.resolvedTarget = tmpRes;

    renderArticlePreview(els.sourcePreview, state.resolvedSource);
    renderArticlePreview(els.targetPreview, state.resolvedTarget);
  });

  // Individual random buttons
  els.randomSourceBtn.addEventListener('click', () => rollSingleArticle('source'));
  els.randomTargetBtn.addEventListener('click', () => rollSingleArticle('target'));

  // 2 Random Articles button
  els.randomPairBtn.addEventListener('click', rollRandomPair);

  // Search form submit
  els.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch();
  });

  // Cancel active search
  els.cancelBtn.addEventListener('click', cancelSearch);

  // History popover
  els.historyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = els.historyPopover.hidden;
    els.historyPopover.hidden = !isHidden;
    els.historyBtn.setAttribute('aria-expanded', String(isHidden));
    if (isHidden) renderHistory();
  });

  els.clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    saveHistory();
    renderHistory();
  });

  document.addEventListener('click', (e) => {
    if (!els.historyPopover.hidden && !els.historyPopover.contains(e.target) && e.target !== els.historyBtn) {
      els.historyPopover.hidden = true;
      els.historyBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Path filters & actions
  els.clearNodeFilterBtn.addEventListener('click', () => {
    setNodeFilter(null);
  });

  els.pathFilterInput.addEventListener('input', (e) => {
    state.textFilter = e.target.value.trim();
    state.visiblePathsLimit = PAGE_SIZE;
    renderPathsList();
  });

  els.showMorePathsBtn.addEventListener('click', () => {
    state.visiblePathsLimit += PAGE_SIZE;
    renderPathsList();
  });

  els.copyBestBtn.addEventListener('click', copyTopPath);

  $('brandHome').addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// ============================================================================
// Theme & Localization
// ============================================================================
function applyTheme(theme) {
  state.theme = theme;
  els.html.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}

function applyLanguage(lang, { clearInputs = false } = {}) {
  state.lang = lang;
  localStorage.setItem(LANG_KEY, lang);
  api.setLanguage(lang);

  const s = t();
  els.html.setAttribute('lang', lang);
  els.html.setAttribute('dir', s.dir);

  els.langButtons.forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Translate all static [data-i18n] nodes
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (typeof s[key] === 'string') {
      node.textContent = s[key];
    }
  });

  els.sourceInput.placeholder = s.sourcePlaceholder;
  els.targetInput.placeholder = s.targetPlaceholder;
  els.pathFilterInput.placeholder = s.filterPlaceholder;
  els.swapBtn.title = s.swapTitle;
  els.randomSourceBtn.title = s.randomOneTitle;
  els.randomTargetBtn.title = s.randomOneTitle;
  els.themeToggle.title = s.themeToggleTitle;
  els.wikiEditionBadge.textContent =
    lang === 'he'
      ? 'he.wikipedia.org · חיפוש רוחב דו-כיווני (BFS)'
      : 'en.wikipedia.org · Bidirectional BFS';

  renderExampleChips();

  if (clearInputs) {
    els.sourceInput.value = '';
    els.targetInput.value = '';
    state.resolvedSource = null;
    state.resolvedTarget = null;
    els.sourcePreview.hidden = true;
    els.targetPreview.hidden = true;
    els.errorBanner.hidden = true;
    els.resultsSection.hidden = true;
    state.currentResult = null;
  } else if (state.currentResult) {
    renderResults(state.currentResult);
  }
}

function renderExampleChips() {
  const list = EXAMPLES[state.lang] || EXAMPLES.en;
  const arrow = state.lang === 'he' ? '←' : '→';
  els.exampleChips.innerHTML = '';

  for (const ex of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'example-chip';
    btn.textContent = `${ex.source} ${arrow} ${ex.target}`;
    btn.addEventListener('click', () => {
      els.sourceInput.value = ex.source;
      els.targetInput.value = ex.target;
      state.resolvedSource = null;
      state.resolvedTarget = null;
      els.sourcePreview.hidden = true;
      els.targetPreview.hidden = true;
      runSearch();
    });
    els.exampleChips.appendChild(btn);
  }
}

// ============================================================================
// Autocomplete Widget
// ============================================================================
function setupAutocomplete(inputEl, dropdownEl, onSelect) {
  let debounceTimer = null;
  let activeIndex = -1;
  let items = [];
  let fetchAbort = null;

  const close = () => {
    dropdownEl.hidden = true;
    inputEl.setAttribute('aria-expanded', 'false');
    activeIndex = -1;
  };

  const renderDropdown = () => {
    if (items.length === 0) {
      close();
      return;
    }
    dropdownEl.innerHTML = '';
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `suggestion-item${idx === activeIndex ? ' is-active' : ''}`;
      btn.setAttribute('role', 'option');
      const thumbHtml = item.thumbnail
        ? `<img class="suggestion-thumb" src="${esc(item.thumbnail)}" alt="" loading="lazy" />`
        : `<span class="suggestion-thumb-placeholder">W</span>`;
      btn.innerHTML = `
        ${thumbHtml}
        <span class="suggestion-body">
          <span class="suggestion-title">${esc(item.title)}</span>
          ${item.description ? `<span class="suggestion-desc">${esc(item.description)}</span>` : ''}
        </span>
      `;
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        onSelect(item);
        close();
      });
      dropdownEl.appendChild(btn);
    });
    dropdownEl.hidden = false;
    inputEl.setAttribute('aria-expanded', 'true');
  };

  inputEl.addEventListener('input', () => {
    const q = inputEl.value.trim();
    clearTimeout(debounceTimer);
    if (fetchAbort) fetchAbort.abort();

    if (q.length < 2) {
      items = [];
      close();
      return;
    }

    debounceTimer = setTimeout(async () => {
      fetchAbort = new AbortController();
      try {
        items = await api.searchArticles(q, { signal: fetchAbort.signal, limit: 7 });
        activeIndex = -1;
        renderDropdown();
      } catch (err) {
        if (err.name !== 'AbortError') close();
      }
    }, 200);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (dropdownEl.hidden || items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % items.length;
      renderDropdown();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + items.length) % items.length;
      renderDropdown();
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      onSelect(items[activeIndex]);
      close();
    } else if (e.key === 'Escape') {
      close();
    }
  });

  inputEl.addEventListener('blur', () => {
    setTimeout(close, 150);
  });
}

function renderArticlePreview(containerEl, info) {
  if (!info || !info.exists) {
    containerEl.hidden = true;
    containerEl.innerHTML = '';
    return;
  }

  const s = t();
  const badges = [];
  if (info.redirectedFrom && info.redirectedFrom.toLowerCase() !== info.title.toLowerCase()) {
    badges.push(`<span class="mini-badge">${esc(s.redirectedFrom(info.redirectedFrom))}</span>`);
  }
  if (info.isDisambiguation) {
    badges.push(`<span class="mini-badge mini-badge-warn">${esc(s.disambiguationWarning)}</span>`);
  }

  containerEl.innerHTML = `
    ${info.thumbnail ? `<img src="${esc(info.thumbnail)}" alt="" />` : ''}
    <div class="article-preview-text">
      <div class="article-preview-title">
        <span>${esc(info.title)}</span>
        ${badges.join('')}
      </div>
      ${info.description ? `<div class="article-preview-desc">${esc(info.description)}</div>` : ''}
    </div>
  `;
  containerEl.hidden = false;
}

// ============================================================================
// Wikipedia Random Article Generators
// ============================================================================
async function rollRandomPair() {
  if (state.searching) return;
  const s = t();

  els.randomPairBtn.disabled = true;
  els.randomPairBtn.classList.add('is-spinning');
  els.randomPairLabel.textContent = s.randomPairLoading;
  els.errorBanner.hidden = true;

  try {
    const articles = await api.getRandomArticles(2);
    if (articles.length < 2) {
      throw new Error('Could not fetch 2 random Wikipedia articles.');
    }
    els.sourceInput.value = articles[0].title;
    els.targetInput.value = articles[1].title;
    state.resolvedSource = articles[0];
    state.resolvedTarget = articles[1];
    renderArticlePreview(els.sourcePreview, articles[0]);
    renderArticlePreview(els.targetPreview, articles[1]);
  } catch (err) {
    showError(s.networkError(err.message));
  } finally {
    els.randomPairBtn.disabled = false;
    els.randomPairBtn.classList.remove('is-spinning');
    els.randomPairLabel.textContent = t().randomPairBtn;
  }
}

async function rollSingleArticle(which) {
  if (state.searching) return;
  const btn = which === 'source' ? els.randomSourceBtn : els.randomTargetBtn;
  btn.disabled = true;
  btn.classList.add('is-spinning');

  try {
    const [article] = await api.getRandomArticles(1);
    if (article) {
      if (which === 'source') {
        els.sourceInput.value = article.title;
        state.resolvedSource = article;
        renderArticlePreview(els.sourcePreview, article);
      } else {
        els.targetInput.value = article.title;
        state.resolvedTarget = article;
        renderArticlePreview(els.targetPreview, article);
      }
    }
  } catch (err) {
    showError(t().networkError(err.message));
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-spinning');
  }
}

// ============================================================================
// Search Orchestration
// ============================================================================
async function runSearch() {
  const s = t();
  const rawSource = els.sourceInput.value.trim();
  const rawTarget = els.targetInput.value.trim();

  els.errorBanner.hidden = true;
  if (!rawSource || !rawTarget) {
    showError(s.enterBothError);
    return;
  }

  if (state.searching) {
    cancelSearch();
  }

  state.searching = true;
  state.abortController = new AbortController();
  const { signal } = state.abortController;

  setSearchingUi(true);
  updateProgressUi({
    phase: 'init',
    forwardDepth: 0,
    backwardDepth: 0,
    forwardFrontierSize: 1,
    backwardFrontierSize: 1,
    pagesExplored: 0,
    linksScanned: 0,
    apiCalls: 0,
    levelProgress: 0,
    levelTotal: 1,
    elapsedMs: 0,
  });

  // Live elapsed timer: pauses active run time & shows sleep time during API backoff
  const startedAt = performance.now();
  const updateElapsedDisplay = (totalMs) => {
    const sleepMs = api.getSleepMs();
    if (api.isSleeping()) {
      const activeMs = Math.max(0, Math.round(totalMs - sleepMs));
      els.telElapsed.textContent = `${formatDuration(activeMs)} · ⏸ ${formatDuration(sleepMs)}`;
      els.telElapsed.classList.add('is-sleeping');
    } else {
      els.telElapsed.textContent = formatDuration(Math.round(totalMs));
      els.telElapsed.classList.remove('is-sleeping');
    }
  };
  const clockId = setInterval(() => {
    if (state.searching) {
      updateElapsedDisplay(performance.now() - startedAt);
    }
  }, 100);

  try {
    // 1. Resolve canonical titles & redirects for both inputs
    const [srcInfo, tgtInfo] = await Promise.all([
      api.resolveArticle(rawSource, { signal }),
      api.resolveArticle(rawTarget, { signal }),
    ]);

    if (!srcInfo.exists) {
      showNotFoundError('source', srcInfo);
      return;
    }
    if (!tgtInfo.exists) {
      showNotFoundError('target', tgtInfo);
      return;
    }

    state.resolvedSource = srcInfo;
    state.resolvedTarget = tgtInfo;
    els.sourceInput.value = srcInfo.title;
    els.targetInput.value = tgtInfo.title;
    renderArticlePreview(els.sourcePreview, srcInfo);
    renderArticlePreview(els.targetPreview, tgtInfo);

    // 2. Run Bidirectional BFS
    const result = await engine.findShortestPaths(srcInfo.title, tgtInfo.title, {
      maxDepth: 6,
      signal,
      onProgress: (tel) => updateProgressUi(tel),
    });

    state.currentResult = result;
    state.activeNodeFilter = null;
    state.textFilter = '';
    state.visiblePathsLimit = PAGE_SIZE;
    els.pathFilterInput.value = '';

    // Save to history if path found
    if (result.found) {
      pushHistory({
        lang: state.lang,
        source: result.source,
        target: result.target,
        degrees: result.degrees,
        totalPaths: result.totalPaths,
        ts: Date.now(),
      });
    }

    renderResults(result);
    els.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    if (err.name === 'AbortError') {
      showError(t().cancelledMsg);
    } else {
      showError(t().networkError(err.message || String(err)));
    }
  } finally {
    clearInterval(clockId);
    state.searching = false;
    state.abortController = null;
    setSearchingUi(false);
  }
}

function cancelSearch() {
  if (state.abortController) {
    state.abortController.abort();
  }
}

function setSearchingUi(isSearching) {
  els.searchBtn.disabled = isSearching;
  els.randomPairBtn.disabled = isSearching;
  els.progressSection.hidden = !isSearching;
  if (isSearching) {
    els.resultsSection.hidden = true;
  }
}

function updateProgressUi(tel) {
  const s = t();
  let phaseMsg = s.phaseInit;
  if (tel.phase === 'expanding_forward') {
    phaseMsg = s.phaseForward(tel.forwardDepth, tel.levelProgress, tel.levelTotal);
  } else if (tel.phase === 'expanding_backward') {
    phaseMsg = s.phaseBackward(tel.backwardDepth, tel.levelProgress, tel.levelTotal);
  } else if (tel.phase === 'checking_bridges') {
    phaseMsg = s.phaseBridges;
  } else if (tel.phase === 'hub_detected') {
    phaseMsg = s.phaseHub;
  } else if (tel.phase === 'frontier_ready') {
    phaseMsg = s.phaseReady;
  }

  els.progressPhase.textContent = phaseMsg;
  els.telElapsed.textContent = formatDuration(tel.elapsedMs);
  els.telForward.textContent = tel.forwardFrontierSize.toLocaleString();
  els.telBackward.textContent = tel.backwardFrontierSize.toLocaleString();
  els.telPages.textContent = tel.pagesExplored.toLocaleString();
  els.telLinks.textContent = formatCompact(tel.linksScanned);
  els.telApi.textContent = tel.apiCalls.toLocaleString();

  const pct =
    tel.levelTotal > 0 ? Math.min(96, Math.max(10, Math.round((tel.levelProgress / tel.levelTotal) * 100))) : 20;
  els.progressBarFill.style.width = `${pct}%`;
}

function showError(message) {
  els.errorBanner.innerHTML = `<div>${esc(message)}</div>`;
  els.errorBanner.hidden = false;
}

function showNotFoundError(which, info) {
  const s = t();
  const suggestions = info.suggestions || [];
  let html = `<div>${esc(s.articleNotFound(info.input))}</div>`;
  if (suggestions.length > 0) {
    html += `<div class="alert-suggestions"><span>${esc(s.didYouMean)}</span>`;
    suggestions.forEach((sug, idx) => {
      html += `<button type="button" class="suggestion-fix-btn" data-fix-idx="${idx}">${esc(sug.title)}</button>`;
    });
    html += `</div>`;
  }
  els.errorBanner.innerHTML = html;
  els.errorBanner.hidden = false;

  els.errorBanner.querySelectorAll('.suggestion-fix-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chosen = suggestions[Number(btn.dataset.fixIdx)];
      if (!chosen) return;
      if (which === 'source') {
        els.sourceInput.value = chosen.title;
      } else {
        els.targetInput.value = chosen.title;
      }
      els.errorBanner.hidden = true;
      runSearch();
    });
  });
}

// ============================================================================
// Results Rendering
// ============================================================================
function renderResults(result) {
  const s = t();
  els.resultsSection.hidden = false;

  // Handle 0 degrees or Not Found
  if (!result.found || result.degrees === 0) {
    els.mainResultsContent.hidden = true;
    els.specialStateCard.hidden = false;

    if (result.degrees === 0) {
      els.specialStateCard.innerHTML = `
        <div class="special-state-icon">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>
          </svg>
        </div>
        <h2>${esc(s.samePageTitle)}</h2>
        <p>${esc(s.samePageBody(result.source))}</p>
      `;
    } else {
      let body = s.noPathMaxDepth;
      if (result.reason === 'dead_end_source') body = s.noPathDeadEndSource(result.source);
      else if (result.reason === 'dead_end_target') body = s.noPathDeadEndTarget(result.target);

      els.specialStateCard.innerHTML = `
        <div class="special-state-icon">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <h2>${esc(s.noPathTitle)}</h2>
        <p>${esc(body)}</p>
      `;
    }
    return;
  }

  els.specialStateCard.hidden = true;
  els.mainResultsContent.hidden = false;

  renderKpis(result);
  renderInsights(result);
  renderGraphSection(result);
  renderAnalytics(result);
  renderPathsList();
}

function renderKpis(result) {
  const s = t();
  const { degrees, totalPaths, stats } = result;
  const topHub = stats.topBottleneck;

  const hubValue = topHub ? topHub.title : s.kpiTopHubNone;
  const hubSub = topHub
    ? s.kpiTopHubShare(topHub.sharePercent, topHub.pathCount.toLocaleString())
    : s.kpiPathsSub(0);

  els.kpiGrid.innerHTML = `
    <div class="kpi-card" style="--kpi-accent: var(--accent-indigo)">
      <span class="kpi-label">${esc(s.kpiDegrees)}</span>
      <span class="kpi-value">${esc(s.kpiClicks(degrees))}</span>
      <span class="kpi-sub">${esc(result.source)} ${state.lang === 'he' ? '←' : '→'} ${esc(result.target)}</span>
    </div>
    <div class="kpi-card" style="--kpi-accent: var(--accent-cyan)">
      <span class="kpi-label">${esc(s.kpiPaths)}</span>
      <span class="kpi-value mono">${totalPaths.toLocaleString()}</span>
      <span class="kpi-sub">${esc(s.kpiPathsSub(stats.uniqueIntermediateNodes))}</span>
    </div>
    <div class="kpi-card" style="--kpi-accent: var(--accent-amber)">
      <span class="kpi-label">${esc(s.kpiTopHub)}</span>
      <span class="kpi-value" title="${esc(hubValue)}">${esc(hubValue)}</span>
      <span class="kpi-sub">${esc(hubSub)}</span>
    </div>
    <div class="kpi-card" style="--kpi-accent: var(--accent-emerald)">
      <span class="kpi-label">${esc(s.kpiPerf)}</span>
      <span class="kpi-value mono">${esc(formatDuration(stats.elapsedMs))}</span>
      <span class="kpi-sub">${esc(s.kpiPerfSub(stats.pagesExplored, stats.linksScanned))}</span>
    </div>
  `;
}

function renderInsights(result) {
  const items = buildInsights(result, state.lang);
  els.insightsList.innerHTML = items
    .map(
      (item) => `
      <li class="insight-item type-${esc(item.type)}">
        <span class="insight-icon">${getInsightSvg(item.icon)}</span>
        <span>${item.text}</span>
      </li>
    `
    )
    .join('');

  els.truncatedNote.hidden = !result.stats.truncatedLevel;
}

function renderGraphSection(result) {
  const s = t();
  const { shownIntermediate, totalIntermediate } = renderPathGraph({
    container: els.graphContainer,
    tooltipEl: els.graphTooltip,
    result,
    lang: state.lang,
    strings: s,
    activeNodeFilter: state.activeNodeFilter,
    onNodeClick: (title) => {
      setNodeFilter(state.activeNodeFilter === title ? null : title);
    },
  });

  if (totalIntermediate > shownIntermediate) {
    els.graphFootnote.textContent = s.graphTruncated(shownIntermediate, totalIntermediate);
    els.graphFootnote.hidden = false;
  } else {
    els.graphFootnote.hidden = true;
  }
}

function renderAnalytics(result) {
  const s = t();
  const { stats, totalPaths } = result;

  // 1. Dominant Bridge Nodes Bar Chart
  if (stats.intermediateNodes.length === 0) {
    els.centralityList.innerHTML = `<div class="empty-analytics">${esc(s.noIntermediateStats)}</div>`;
  } else {
    const topNodes = stats.intermediateNodes.slice(0, 12);
    els.centralityList.innerHTML = '';

    for (const node of topNodes) {
      const isDominant = totalPaths > 1 && node.share >= 0.5;
      const isActive = state.activeNodeFilter === node.title;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `centrality-row${isActive ? ' is-active' : ''}`;
      btn.innerHTML = `
        <div class="centrality-top">
          <div class="centrality-name-wrap">
            <span class="centrality-name" title="${esc(node.title)}">${esc(node.title)}</span>
            <span class="hop-pill">${esc(s.hopLabel(node.layer))}</span>
          </div>
          <span class="centrality-numbers">${node.sharePercent}% <small>(${node.pathCount.toLocaleString()})</small></span>
        </div>
        <div class="bar-track">
          <div class="bar-fill${isDominant ? ' is-dominant' : ''}" style="width: ${Math.max(3, node.sharePercent)}%"></div>
        </div>
      `;
      btn.addEventListener('click', () => {
        setNodeFilter(state.activeNodeFilter === node.title ? null : node.title);
      });
      els.centralityList.appendChild(btn);
    }
  }

  // 2. Hop-by-Hop Summary & Layer Breakdown
  if (stats.hopStats.length === 0) {
    els.hopSummaryGrid.innerHTML = '';
    els.hopBreakdown.innerHTML = `<div class="empty-analytics">${esc(s.noIntermediateStats)}</div>`;
    return;
  }

  const arrow = state.lang === 'he' ? '←' : '→';
  const summaryBoxes = [];

  if (stats.topGateway) {
    summaryBoxes.push({
      label: s.gatewayLabel,
      val: stats.topGateway.title,
      sub: `${stats.topGateway.sharePercent}% · ${s.pathsCountShort(stats.topGateway.pathCount)}`,
    });
  }
  if (stats.topFunnel && stats.hopStats.length > 1) {
    summaryBoxes.push({
      label: s.funnelLabel,
      val: stats.topFunnel.title,
      sub: `${stats.topFunnel.sharePercent}% · ${s.pathsCountShort(stats.topFunnel.pathCount)}`,
    });
  } else if (stats.hopStats.length === 1) {
    summaryBoxes.push({
      label: s.diversityLabel,
      val: `${stats.hopStats[0].diversityScore}%`,
      sub: s.uniqueArticles(stats.hopStats[0].uniqueNodes),
    });
  }
  if (stats.topEdge) {
    summaryBoxes.push({
      label: s.strongestLinkLabel,
      val: `${stats.topEdge.from} ${arrow} ${stats.topEdge.to}`,
      sub: `${Math.round(stats.topEdge.share * 1000) / 10}% · ${s.pathsCountShort(stats.topEdge.pathCount)}`,
    });
  }
  summaryBoxes.push({
    label: s.concentrationLabel,
    val: `${stats.concentrationScore}%`,
    sub: `${stats.totalDagEdges} ${state.lang === 'he' ? 'קישורים בגרף הקצר' : 'edges in shortest DAG'}`,
  });

  els.hopSummaryGrid.innerHTML = summaryBoxes
    .slice(0, 4)
    .map(
      (b) => `
      <div class="mini-stat-box">
        <span class="mini-stat-label">${esc(b.label)}</span>
        <span class="mini-stat-val" title="${esc(b.val)}">${esc(b.val)}</span>
        <span class="mini-stat-sub">${esc(b.sub)}</span>
      </div>
    `
    )
    .join('');

  els.hopBreakdown.innerHTML = stats.hopStats
    .map(
      (hop) => `
      <div class="hop-card">
        <div class="hop-card-head">
          <span>${esc(s.hopLabel(hop.hop))} · ${esc(s.uniqueArticles(hop.uniqueNodes))}</span>
          <span class="mono">${esc(s.diversityLabel)}: ${hop.diversityScore}%</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width: ${Math.max(4, hop.diversityScore)}%"></div>
        </div>
        <div class="hop-card-details">
          <span>${esc(s.topAtHop)}: <strong>${esc(hop.topNode?.title || '—')}</strong> (${hop.topNode?.sharePercent || 0}%)</span>
        </div>
      </div>
    `
    )
    .join('');
}

function setNodeFilter(nodeTitle) {
  state.activeNodeFilter = nodeTitle;
  state.visiblePathsLimit = PAGE_SIZE;
  if (state.currentResult) {
    renderGraphSection(state.currentResult);
    renderAnalytics(state.currentResult);
    renderPathsList();
  }
}

function renderPathsList() {
  const result = state.currentResult;
  if (!result) return;
  const s = t();

  // Active node chip
  if (state.activeNodeFilter) {
    els.activeNodeChipText.textContent = s.filteredByNode(state.activeNodeFilter);
    els.activeNodeChip.hidden = false;
  } else {
    els.activeNodeChipText.textContent = '';
    els.activeNodeChip.hidden = true;
  }

  let filtered = result.enumeratedPaths;
  if (state.activeNodeFilter) {
    filtered = filtered.filter((p) => p.includes(state.activeNodeFilter));
  }
  if (state.textFilter) {
    const q = state.textFilter.toLowerCase();
    filtered = filtered.filter((p) => p.some((node) => node.toLowerCase().includes(q)));
  }

  const totalMatches =
    !state.activeNodeFilter && !state.textFilter ? result.totalPaths : filtered.length;
  const visible = filtered.slice(0, state.visiblePathsLimit);
  els.pathsCountSubtitle.textContent = s.pathsShowing(visible.length, totalMatches);

  if (visible.length === 0) {
    els.pathsList.innerHTML = `<div class="empty-analytics">${esc(s.noMatchingPaths)}</div>`;
    els.pathsFooter.hidden = true;
    return;
  }

  const arrow = state.lang === 'he' ? '←' : '→';
  const nodeStats = result.dag.nodeStats;
  const totalPaths = result.totalPaths;

  els.pathsList.innerHTML = visible
    .map((path, idx) => {
      const pills = path
        .map((title, step) => {
          const isSource = step === 0;
          const isTarget = step === path.length - 1;
          const stat = nodeStats.get(title);
          const isDominant = !isSource && !isTarget && totalPaths > 1 && (stat?.share || 0) >= 0.5;
          const cls = isSource ? 'is-source' : isTarget ? 'is-target' : isDominant ? 'is-dominant' : '';
          const url = api.getArticleUrl(title);
          const pctBadge =
            isDominant && stat ? `<span class="node-pill-pct">${Math.round(stat.sharePercent)}%</span>` : '';
          return `<a class="node-pill ${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.openInWiki)}">${esc(title)}${pctBadge}</a>`;
        })
        .join(`<span class="path-arrow" aria-hidden="true">${arrow}</span>`);

      return `
        <div class="path-row">
          <span class="path-index">#${idx + 1}</span>
          <div class="path-chain">${pills}</div>
        </div>
      `;
    })
    .join('');

  const remaining = filtered.length - visible.length;
  if (remaining > 0) {
    els.showMorePathsBtn.textContent = s.showMorePaths(remaining);
    els.pathsFooter.hidden = false;
  } else {
    els.pathsFooter.hidden = true;
  }
}

async function copyTopPath() {
  const result = state.currentResult;
  if (!result || !result.enumeratedPaths.length) return;
  const arrow = state.lang === 'he' ? ' ← ' : ' → ';
  const best = result.enumeratedPaths[0].join(arrow);
  const summary = `${best} (${result.degrees} ${state.lang === 'he' ? 'לחיצות' : 'clicks'}, ${result.totalPaths} ${
    state.lang === 'he' ? 'מסלולים קצרים' : 'shortest paths'
  })`;
  try {
    await navigator.clipboard.writeText(summary);
    els.copyBestLabel.textContent = t().copied;
    setTimeout(() => {
      els.copyBestLabel.textContent = t().copyBestPath;
    }, 1800);
  } catch {
    // Fallback ignored
  }
}

// ============================================================================
// Recent History Persistence
// ============================================================================
function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 12)));
  } catch {
    // Ignore quota errors
  }
}

function pushHistory(entry) {
  state.history = state.history.filter(
    (h) => !(h.lang === entry.lang && h.source === entry.source && h.target === entry.target)
  );
  state.history.unshift(entry);
  state.history = state.history.slice(0, 12);
  saveHistory();
}

function renderHistory() {
  const s = t();
  if (state.history.length === 0) {
    els.historyList.innerHTML = `<div class="history-empty">${esc(s.historyEmpty)}</div>`;
    return;
  }

  els.historyList.innerHTML = '';
  for (const item of state.history) {
    const arrow = item.lang === 'he' ? '←' : '→';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-item';
    btn.innerHTML = `
      <span class="history-item-route">
        <span class="mini-badge">${esc(item.lang.toUpperCase())}</span>
        <span>${esc(item.source)} ${arrow} ${esc(item.target)}</span>
      </span>
      <span class="history-item-meta">
        <span>${esc(STRINGS[item.lang]?.kpiClicks(item.degrees) || `${item.degrees} clicks`)}</span>
        <span>·</span>
        <span>${item.totalPaths.toLocaleString()} ${item.lang === 'he' ? 'מסלולים' : 'paths'}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      els.historyPopover.hidden = true;
      els.historyBtn.setAttribute('aria-expanded', 'false');
      if (item.lang !== state.lang) {
        applyLanguage(item.lang, { clearInputs: false });
      }
      els.sourceInput.value = item.source;
      els.targetInput.value = item.target;
      state.resolvedSource = null;
      state.resolvedTarget = null;
      els.sourcePreview.hidden = true;
      els.targetPreview.hidden = true;
      runSearch();
    });
    els.historyList.appendChild(btn);
  }
}

function getInsightSvg(name) {
  const icons = {
    lock: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    target: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
    zap: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
    sparkles: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3z"/></svg>',
    layers: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    git: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/></svg>',
    route: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>',
    compass: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  };
  return icons[name] || icons.sparkles;
}

init();
