(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let lastRowsCache = null;
  let lastCacheTime = 0;

  const labelPatterns = [
    // EN
    'view all comments', 'see more comments', 'load more comments', 'view replies', 'see replies',
    // ID
    'lihat semua komentar', 'lihat komentar lainnya', 'lihat balasan', 'muat komentar', 'tampilkan komentar'
  ];

  const utilityTexts = [
    'hide replies', 'view replies', 'see replies', 'balas', 'reply',
    'see translation', 'lihat terjemahan', 'translate', 'terjemahan',
    'likes', 'like'
  ];

  const textIncludesAny = (text, patterns) => {
    const t = (text || '').toLowerCase();
    return patterns.some((p) => t.includes(p));
  };

  const isUtilityText = (text) => {
    const t = (text || '').toLowerCase();
    // match exact common utility lines like "16 likes"
    if (/^\d+\s+likes?$/.test(t)) return true;
    return utilityTexts.some((u) => t === u || t.includes(u));
  };

  const clickButtonsToExpand = async () => {
    let clicked = 0;
    for (let i = 0; i < 10; i++) {
      const btns = Array.from(document.querySelectorAll('button, div[role="button"], a[role="button"]'));
      let found = false;
      for (const b of btns) {
        const text = b.textContent?.trim() || '';
        if (!text) continue;
        if (textIncludesAny(text, labelPatterns)) {
          try {
            b.click();
            clicked++;
            found = true;
            await sleep(400);
          } catch (_) {}
        }
      }
      if (!found) break;
    }
    return clicked;
  };

  const getScrollableContainer = () => {
    const dialog = document.querySelector('div[role="dialog"]');
    if (dialog) {
      // Try to find a scrollable comments container inside dialog
      const candidates = Array.from(dialog.querySelectorAll('div'));
      const scrollable = candidates.find((el) => {
        const style = getComputedStyle(el);
        const hasOverflow = /(auto|scroll)/.test(style.overflowY);
        const hasUL = el.querySelector('ul li time') || el.querySelector('time');
        return hasOverflow && hasUL;
      });
      return scrollable || dialog;
    }
    // Fallback to main feed
    const main = document.querySelector('main') || document.body;
    return main;
  };

  const scrollToLoadAll = async () => {
    const cont = getScrollableContainer();
    let lastCount = 0;
    let stableRounds = 0;
    for (let i = 0; i < 30; i++) { // up to ~30 scroll cycles
      const liCount = document.querySelectorAll('li time').length;
      if (liCount <= lastCount) {
        stableRounds++;
      } else {
        stableRounds = 0;
        lastCount = liCount;
      }
      cont.scrollTo({ top: cont.scrollHeight, behavior: 'auto' });
      await sleep(500);
      // try expanding any buttons each round
      await clickButtonsToExpand();
      if (stableRounds >= 3) break; // no new comments for some rounds
    }
  };

  const cleanText = (s) => (s || '').replace(/\s+/g, ' ').trim();

  const extractUsername = (li) => {
    // 1) Prefer anchors that look like profile links: /username/
    const links = Array.from(li.querySelectorAll('a'));
    const profileLink = links.find((a) => {
      const href = a.getAttribute('href') || '';
      const txt = cleanText(a.textContent || '');
      return /^\/[A-Za-z0-9._]+\/$/.test(href) && /^[A-Za-z0-9._]+$/.test(txt);
    });
    if (profileLink) return cleanText(profileLink.textContent || '');

    // 2) Fallback: try to read from profile image alt ("username's profile picture")
    const imgAlt = li.querySelector('img[alt]')?.getAttribute('alt') || '';
    if (imgAlt) {
      const m = imgAlt.match(/^([A-Za-z0-9._]+)/);
      if (m) return m[1];
    }

    // 3) Fallback: first token of raw text that matches username pattern
    const raw = cleanText(li.textContent || '');
    const token = raw.split(/\s+/)[0] || '';
    if (/^[A-Za-z0-9._]+$/.test(token) && !isUtilityText(token)) return token;

    // 4) As a last resort: any link text that looks like a username and not a utility
    const anyUser = links.find((a) => {
      const href = a.getAttribute('href') || '';
      const txt = cleanText(a.textContent || '');
      const badHref = href.includes('/p/') || href.includes('/explore/') || href.includes('/stories/');
      return !badHref && /^[A-Za-z0-9._]+$/.test(txt) && !isUtilityText(txt);
    });
    if (anyUser) return cleanText(anyUser.textContent || '');
    return '';
  };

  const extractCommentText = (li) => {
    // Prefer spans with dir="auto" and without nested links
    const spansAuto = Array.from(li.querySelectorAll('span[dir="auto"]'));
    const spanNoLinks = spansAuto.find((s) => !s.querySelector('a')) || spansAuto[0];
    let txt = cleanText(spanNoLinks?.textContent || '');

    if (!txt) {
      const candidates = Array.from(li.querySelectorAll('span'))
        .map((s) => cleanText(s.textContent || ''))
        .filter((t) => t && !isUtilityText(t));
      txt = candidates.sort((a, b) => b.length - a.length)[0] || '';
    }

    const username = extractUsername(li);
    if (username && txt.startsWith(username)) {
      txt = cleanText(txt.slice(username.length));
    }
    // Remove utility phrases
    if (isUtilityText(txt)) return '';
    txt = txt.replace(/^(reply|balas)\s*/i, '')
             .replace(/(see translation|lihat terjemahan)/gi, '')
             .replace(/^\d+\s+likes?$/i, '')
             .trim();
    return txt;
  };

  const extractTimestamp = (li) => {
    const t = li.querySelector('time');
    const iso = t?.getAttribute('datetime') || '';
    const display = cleanText(t?.textContent || '');
    return { iso, display };
  };

  const extractPermalink = () => {
    // Try to get current post permalink (URL of the page)
    return location.href;
  };

  const collectComments = () => {
    // Collect comments where there is a time element inside li
    const items = Array.from(document.querySelectorAll('li')).filter((li) => li.querySelector('time'));
    const data = [];
    for (const li of items) {
      const username = extractUsername(li);
      const text = extractCommentText(li);
      if (!username || !text || isUtilityText(text)) continue; // skip non-comment items
      const ts = extractTimestamp(li);
      data.push({
        username,
        text,
        timestamp_iso: ts.iso,
        timestamp_display: ts.display,
        post_url: extractPermalink()
      });
    }
    // Deduplicate by username+text+timestamp
    const seen = new Set();
    const unique = [];
    for (const d of data) {
      const key = `${d.username}||${d.text}||${d.timestamp_iso}`;
      if (!seen.has(key)) { seen.add(key); unique.push(d); }
    }
    return unique;
  };

  const toCSV = (rows) => {
    const header = ['username', 'text', 'timestamp_iso', 'timestamp_display', 'post_url'];
    const esc = (v) => {
      const s = String(v ?? '');
      const needsQuote = /[",\n]/.test(s);
      const quoted = '"' + s.replace(/"/g, '""') + '"';
      return needsQuote ? quoted : s;
    };
    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push([
        esc(r.username), esc(r.text), esc(r.timestamp_iso), esc(r.timestamp_display), esc(r.post_url)
      ].join(','));
    }
    return lines.join('\n');
  };

  const download = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const scrapeAndExport = async (format = 'csv') => {
    // Try to expand and scroll to load as many comments as possible
    await clickButtonsToExpand();
    await scrollToLoadAll();
    const rows = collectComments();
    // cache preview/export result for re-use
    lastRowsCache = rows;
    lastCacheTime = Date.now();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    if (format === 'json') {
      download(JSON.stringify(rows, null, 2), `instagram-comments-${timestamp}.json`, 'application/json');
    } else {
      const csv = toCSV(rows);
      download(csv, `instagram-comments-${timestamp}.csv`, 'text/csv');
    }
    return { count: rows.length };
  };

  const exportRows = async (rows, format = 'csv') => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    if (format === 'json') {
      download(JSON.stringify(rows, null, 2), `instagram-comments-${timestamp}.json`, 'application/json');
    } else {
      const csv = toCSV(rows);
      download(csv, `instagram-comments-${timestamp}.csv`, 'text/csv');
    }
    return { count: rows.length };
  };

  // Listen from popup
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'SCRAPE_AND_EXPORT') {
      scrapeAndExport(msg.format).then((res) => sendResponse(res));
      return true; // async response
    }
    if (msg?.type === 'SCRAPE_PREVIEW') {
      (async () => {
        try {
          await clickButtonsToExpand();
          await scrollToLoadAll();
          const rows = collectComments();
          lastRowsCache = rows;
          lastCacheTime = Date.now();
          sendResponse({ count: rows.length, ts: lastCacheTime });
        } catch (e) {
          sendResponse({ error: 'Failed to collect comments: ' + (e?.message || e) });
        }
      })();
      return true;
    }
    if (msg?.type === 'GET_CACHE_PREVIEW') {
      const limit = Math.max(1, Math.min(500, Number(msg.limit) || 100));
      const rows = Array.isArray(lastRowsCache) ? lastRowsCache.slice(0, limit) : [];
      sendResponse({ rows, count: lastRowsCache?.length || 0, ts: lastCacheTime });
      return true;
    }
    if (msg?.type === 'EXPORT_FROM_CACHE') {
      (async () => {
        try {
          if (!lastRowsCache || !Array.isArray(lastRowsCache)) {
            // If no cache exists, scrape first to ensure data
            await clickButtonsToExpand();
            await scrollToLoadAll();
            lastRowsCache = collectComments();
            lastCacheTime = Date.now();
          }
          const res = await exportRows(lastRowsCache, msg.format || 'csv');
          sendResponse(res);
        } catch (e) {
          sendResponse({ error: 'Export failed: ' + (e?.message || e) });
        }
      })();
      return true;
    }
  });
})();