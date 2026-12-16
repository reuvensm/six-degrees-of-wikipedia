/**
 * Wikipedia MediaWiki Action API Client
 * Supports English (en) and Hebrew (he) Wikipedia with CORS (origin=*),
 * concurrency limiting, exponential backoff retries, AbortSignal, and caching.
 */

const MAX_CONCURRENCY = 4;
const MAX_OUTGOING_PAGES = 5;  // up to 2,500 outgoing links per article
const MAX_INCOMING_PAGES = 4;  // up to 2,000 incoming links per article before treating as hub

export class WikiApiClient {
  constructor(lang = 'en') {
    this.lang = lang;
    this.outgoingCache = new Map(); // lang:title -> string[]
    this.incomingCache = new Map(); // lang:title -> { links: string[], complete: boolean }
    this.metaCache = new Map();     // lang:title -> article info
    this.activeRequests = 0;
    this.queue = [];
    this.requestCount = 0;
    this.cooldownUntil = 0;
    this.activeSleeps = 0;
    this.currentSleepStart = 0;
    this.totalSleepMs = 0;
  }

  setLanguage(lang) {
    this.lang = lang;
  }

  getEndpoint(lang = this.lang) {
    return `https://${lang}.wikipedia.org/w/api.php`;
  }

  getArticleUrl(title, lang = this.lang) {
    return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
  }

  resetStats() {
    this.requestCount = 0;
    this.activeSleeps = 0;
    this.currentSleepStart = 0;
    this.totalSleepMs = 0;
  }

  isSleeping() {
    return this.activeSleeps > 0;
  }

  getSleepMs() {
    const ongoing = this.activeSleeps > 0 ? performance.now() - this.currentSleepStart : 0;
    return Math.round(this.totalSleepMs + ongoing);
  }

  async _trackedSleep(ms, signal) {
    if (this.activeSleeps === 0) {
      this.currentSleepStart = performance.now();
    }
    this.activeSleeps++;
    try {
      await sleep(ms, signal);
    } finally {
      this.activeSleeps--;
      if (this.activeSleeps === 0) {
        this.totalSleepMs += performance.now() - this.currentSleepStart;
        this.currentSleepStart = 0;
      }
    }
  }

  /**
   * Concurrency-controlled fetch to MediaWiki API with retries and AbortSignal.
   */
  async request(params, { signal, lang = this.lang } = {}) {
    if (signal?.aborted) {
      throw new DOMException('Search cancelled', 'AbortError');
    }

    return new Promise((resolve, reject) => {
      const task = async () => {
        if (signal?.aborted) {
          reject(new DOMException('Search cancelled', 'AbortError'));
          return;
        }
        this.activeRequests++;
        try {
          const data = await this._fetchWithRetry(params, { signal, lang });
          resolve(data);
        } catch (err) {
          reject(err);
        } finally {
          this.activeRequests--;
          this._drainQueue();
        }
      };

      if (this.activeRequests < MAX_CONCURRENCY) {
        task();
      } else {
        this.queue.push(task);
      }
    });
  }

  _drainQueue() {
    while (this.activeRequests < MAX_CONCURRENCY && this.queue.length > 0) {
      const next = this.queue.shift();
      next();
    }
  }

  async _fetchWithRetry(params, { signal, lang }) {
    const url = new URL(this.getEndpoint(lang));
    url.searchParams.set('origin', '*');
    url.searchParams.set('format', 'json');
    url.searchParams.set('formatversion', '2');
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v));
      }
    }

    const maxAttempts = 5;
    let lastError;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Search cancelled', 'AbortError');
      }
      const waitMs = this.cooldownUntil - Date.now();
      if (waitMs > 0) {
        await this._trackedSleep(waitMs, signal);
      }
      try {
        this.requestCount++;
        const resp = await fetch(url.toString(), { signal });
        if (resp.status === 429 || resp.status >= 500) {
          lastError = new Error(`Wikipedia API HTTP ${resp.status}`);
          const retryAfter = Number(resp.headers.get('Retry-After'));
          const backoff = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 10000)
            : Math.min(800 * Math.pow(2, attempt) + Math.random() * 300, 10000);
          this.cooldownUntil = Math.max(this.cooldownUntil, Date.now() + Math.min(backoff, 2500));
          if (attempt < maxAttempts - 1) {
            await this._trackedSleep(backoff, signal);
            continue;
          }
          throw lastError;
        }
        if (!resp.ok) {
          throw new Error(`Wikipedia API HTTP ${resp.status}`);
        }
        const json = await resp.json();
        if (json.error) {
          throw new Error(json.error.info || json.error.code || 'Wikipedia API error');
        }
        return json;
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        lastError = err;
        if (attempt < maxAttempts - 1) {
          await sleep(300 * Math.pow(2, attempt), signal);
        }
      }
    }
    throw lastError || new Error('Failed to reach Wikipedia API');
  }

  /**
   * Prefix-based autocomplete search with thumbnails and short descriptions.
   */
  async searchArticles(query, { signal, limit = 7 } = {}) {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const data = await this.request(
      {
        action: 'query',
        generator: 'prefixsearch',
        gpssearch: trimmed,
        gpsnamespace: 0,
        gpslimit: limit,
        prop: 'pageimages|description',
        piprop: 'thumbnail',
        pithumbsize: 96,
        redirects: 1,
      },
      { signal }
    );

    const pages = data.query?.pages || [];
    if (pages.length > 0) {
      return pages
        .filter((p) => !p.missing && p.ns === 0)
        .sort((a, b) => (a.index ?? 999) - (b.index ?? 999))
        .map((p) => ({
          title: p.title,
          description: p.description || '',
          thumbnail: p.thumbnail?.source || null,
        }));
    }

    // Fallback to fuzzy full-text search if prefixsearch has no hits
    const fallback = await this.request(
      {
        action: 'query',
        list: 'search',
        srsearch: trimmed,
        srnamespace: 0,
        srlimit: limit,
      },
      { signal }
    );

    return (fallback.query?.search || []).map((item) => ({
      title: item.title,
      description: stripHtml(item.snippet || ''),
      thumbnail: null,
    }));
  }

  /**
   * Resolve a user-typed article title (handles capitalization & redirects) and fetch metadata.
   */
  async resolveArticle(rawTitle, { signal } = {}) {
    const cleaned = rawTitle.trim();
    if (!cleaned) return { exists: false, input: rawTitle };

    const data = await this.request(
      {
        action: 'query',
        titles: cleaned,
        redirects: 1,
        prop: 'info|pageimages|description|pageprops|extracts',
        piprop: 'thumbnail',
        pithumbsize: 140,
        ppprop: 'disambiguation',
        exintro: 1,
        explaintext: 1,
        exsentences: 1,
      },
      { signal }
    );

    const page = data.query?.pages?.[0];
    if (!page || page.missing || page.invalid) {
      // Grab closest suggestions so user can fix a typo with one click
      const suggestions = await this.searchArticles(cleaned, { signal, limit: 4 }).catch(() => []);
      return {
        exists: false,
        input: cleaned,
        suggestions,
      };
    }

    const redirectEntry = data.query?.redirects?.[0] || null;
    const info = {
      exists: true,
      input: cleaned,
      title: page.title,
      pageid: page.pageid,
      description: page.description || '',
      extract: page.extract || '',
      thumbnail: page.thumbnail?.source || null,
      isDisambiguation: Boolean(page.pageprops && 'disambiguation' in page.pageprops),
      redirectedFrom: redirectEntry ? redirectEntry.from : null,
      url: this.getArticleUrl(page.title),
    };

    this.metaCache.set(`${this.lang}:${page.title}`, info);
    return info;
  }

  /**
   * Fetch 2 random articles using Wikipedia's official Random Page generator.
   * Requests a small pool of mainspace non-redirect random pages and prefers
   * non-disambiguation articles with outgoing links so games are always playable.
   */
  async getRandomArticles(count = 2, { signal } = {}) {
    const poolSize = Math.max(count + 6, 8);
    const data = await this.request(
      {
        action: 'query',
        generator: 'random',
        grnnamespace: 0,
        grnfilterredir: 'nonredirects',
        grnlimit: poolSize,
        prop: 'info|pageimages|description|pageprops',
        piprop: 'thumbnail',
        pithumbsize: 140,
        ppprop: 'disambiguation',
      },
      { signal }
    );

    const pages = (data.query?.pages || []).filter((p) => !p.missing && p.ns === 0);

    // Prefer non-disambiguation articles with substantial content (avoids empty stubs)
    const preferred = pages.filter(
      (p) => !(p.pageprops && 'disambiguation' in p.pageprops) && (p.length || 0) >= 1500
    );
    const fallback = pages.filter((p) => !preferred.includes(p));
    const chosen = [...preferred, ...fallback].slice(0, count);

    return chosen.map((p) => {
      const info = {
        exists: true,
        input: p.title,
        title: p.title,
        pageid: p.pageid,
        description: p.description || '',
        thumbnail: p.thumbnail?.source || null,
        isDisambiguation: Boolean(p.pageprops && 'disambiguation' in p.pageprops),
        redirectedFrom: null,
        url: this.getArticleUrl(p.title),
      };
      this.metaCache.set(`${this.lang}:${p.title}`, info);
      return info;
    });
  }

  /**
   * Fetch outgoing mainspace links for a single article, resolving redirects and filtering redlinks.
   * Returns { links: string[], complete: boolean }.
   */
  async getOutgoingLinks(title, { signal } = {}) {
    const cacheKey = `${this.lang}:${title}`;
    if (this.outgoingCache.has(cacheKey)) {
      return this.outgoingCache.get(cacheKey);
    }

    const links = new Set();
    let continueParams = {};
    let pagesFetched = 0;
    let hasMore = false;

    while (pagesFetched < MAX_OUTGOING_PAGES) {
      const data = await this.request(
        {
          action: 'query',
          titles: title,
          generator: 'links',
          gplnamespace: 0,
          gpllimit: 500,
          redirects: 1,
          ...continueParams,
        },
        { signal }
      );

      const pages = data.query?.pages || [];
      for (const p of pages) {
        if (!p.missing && p.ns === 0 && p.title && p.title !== title) {
          links.add(p.title);
        }
      }

      pagesFetched++;
      if (data.continue && data.continue.gplcontinue) {
        hasMore = true;
        continueParams = {
          gplcontinue: data.continue.gplcontinue,
          continue: data.continue.continue || '',
        };
      } else {
        hasMore = false;
        break;
      }
    }

    const complete = !hasMore;
    const result = { links: Array.from(links), complete };
    this.outgoingCache.set(cacheKey, result);
    return result;
  }

  /**
   * Fetch incoming mainspace links (pages linking TO `title`).
   * Returns { links: string[], complete: boolean }.
   * If a mega-hub exceeds MAX_INCOMING_PAGES, complete is false so BFS can adapt.
   */
  async getIncomingLinks(title, { signal } = {}) {
    const cacheKey = `${this.lang}:${title}`;
    if (this.incomingCache.has(cacheKey)) {
      return this.incomingCache.get(cacheKey);
    }

    const links = new Set();
    let continueParams = {};
    let pagesFetched = 0;
    let hasMore = false;

    while (pagesFetched < MAX_INCOMING_PAGES) {
      const data = await this.request(
        {
          action: 'query',
          titles: title,
          prop: 'linkshere',
          lhnamespace: 0,
          lhshow: '!redirect',
          lhlimit: 500,
          ...continueParams,
        },
        { signal }
      );

      const page = data.query?.pages?.[0];
      const incoming = page?.linkshere || [];
      for (const item of incoming) {
        if (item.ns === 0 && item.title && item.title !== title) {
          links.add(item.title);
        }
      }

      pagesFetched++;
      if (data.continue && data.continue.lhcontinue) {
        hasMore = true;
        continueParams = {
          lhcontinue: data.continue.lhcontinue,
          continue: data.continue.continue || '',
        };
      } else {
        hasMore = false;
        break;
      }
    }

    const complete = !hasMore;
    const result = { links: Array.from(links), complete };
    this.incomingCache.set(cacheKey, result);
    return result;
  }

  /**
   * Fetch redirect aliases pointing TO a target article (used for mega-hub fast bridge checks).
   */
  async getRedirectAliases(title, { signal, limit = 30 } = {}) {
    const data = await this.request(
      {
        action: 'query',
        titles: title,
        prop: 'redirects',
        rdnamespace: 0,
        rdlimit: limit,
      },
      { signal }
    );
    const page = data.query?.pages?.[0];
    return (page?.redirects || []).map((r) => r.title);
  }

  /**
   * Fast batch check: which pages in `sourceTitles` link directly to any title in `targetTitles`?
   * Checks up to 50 source titles per single API call using `pltitles`.
   * Returns Array<{ from: string, to: string }>.
   */
  async checkDirectLinksBatch(sourceTitles, targetTitles, { signal } = {}) {
    if (!sourceTitles.length || !targetTitles.length) return [];

    const targetSlice = targetTitles.slice(0, 20);
    const plTitlesParam = targetSlice.join('|');
    const chunks = chunkArray(sourceTitles, 20);
    const hits = [];

    let failedChunks = 0;
    let lastChunkError = null;

    await Promise.all(
      chunks.map(async (chunk) => {
        try {
          let continueParams = {};
          for (let guard = 0; guard < 4; guard++) {
            const data = await this.request(
              {
                action: 'query',
                titles: chunk.join('|'),
                prop: 'links',
                plnamespace: 0,
                pltitles: plTitlesParam,
                pllimit: 500,
                ...continueParams,
              },
              { signal }
            );

            for (const page of data.query?.pages || []) {
              if (page.links && page.links.length > 0) {
                for (const link of page.links) {
                  hits.push({ from: page.title, to: link.title });
                }
              }
            }

            if (data.continue && data.continue.plcontinue) {
              continueParams = {
                plcontinue: data.continue.plcontinue,
                continue: data.continue.continue || '',
              };
            } else {
              break;
            }
          }
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          failedChunks += 1;
          lastChunkError = err;
        }
      })
    );

    if (failedChunks === chunks.length && lastChunkError) {
      throw lastChunkError;
    }

    return hits;
  }

  /**
   * Fetch brief metadata (descriptions) for a batch of titles (e.g. top hub nodes in results).
   */
  async getBatchDescriptions(titles, { signal } = {}) {
    const uncached = titles.filter((t) => !this.metaCache.has(`${this.lang}:${t}`));
    if (uncached.length > 0) {
      const chunks = chunkArray(uncached, 20);
      await Promise.all(
        chunks.map(async (chunk) => {
          try {
            const data = await this.request(
              {
                action: 'query',
                titles: chunk.join('|'),
                prop: 'description|pageimages',
                piprop: 'thumbnail',
                pithumbsize: 96,
              },
              { signal }
            );
            for (const p of data.query?.pages || []) {
              if (!p.missing && p.title) {
                this.metaCache.set(`${this.lang}:${p.title}`, {
                  title: p.title,
                  description: p.description || '',
                  thumbnail: p.thumbnail?.source || null,
                  url: this.getArticleUrl(p.title),
                });
              }
            }
          } catch {
            // Non-critical enrichment; ignore failure
          }
        })
      );
    }

    const result = new Map();
    for (const t of titles) {
      const meta = this.metaCache.get(`${this.lang}:${t}`);
      if (meta) result.set(t, meta);
    }
    return result;
  }
}

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function stripHtml(html) {
  return html.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(id);
          reject(new DOMException('Search cancelled', 'AbortError'));
        },
        { once: true }
      );
    }
  });
}
