const sendMessageToActiveTab = async (message) => {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab) return resolve({ error: 'No active tab found.' });

      // Validasi domain Instagram
      const url = tab.url || '';
      if (!/https:\/\/www\.instagram\.com\//.test(url)) {
        return resolve({ error: 'Open an Instagram post page first.' });
      }

      // Coba kirim pesan ke content script
      chrome.tabs.sendMessage(tab.id, message, async (resp) => {
        const lastErr = chrome.runtime.lastError;
        if (lastErr || resp === undefined) {
          // Fallback: inject content script lalu coba lagi
          try {
            await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
            chrome.tabs.sendMessage(tab.id, message, (resp2) => {
              const lastErr2 = chrome.runtime.lastError;
              if (lastErr2 || resp2 === undefined) {
                resolve({ error: 'Failed to contact content script in the active tab.' });
              } else {
                resolve(resp2);
              }
            });
          } catch (e) {
            resolve({ error: 'Failed to inject content script: ' + (e?.message || e) });
          }
        } else {
          resolve(resp);
        }
      });
    });
  });
};

const statusEl = document.getElementById('status');
const btnCheck = document.getElementById('checkBtn');
const btnCsv = document.getElementById('scrapeCsv');
const btnJson = document.getElementById('scrapeJson');
const tableWrap = document.getElementById('tableWrap');
const tableBody = document.querySelector('#previewTable tbody');

const setExportEnabled = (enabled) => {
  btnCsv.disabled = !enabled;
  btnJson.disabled = !enabled;
};

btnCheck.addEventListener('click', async () => {
  statusEl.textContent = 'Scraping comments...';
  const res = await sendMessageToActiveTab({ type: 'SCRAPE_PREVIEW' });
  if (!res || res.error) {
    statusEl.textContent = res?.error || 'Failed to run preview in the active tab.';
    setExportEnabled(false);
    return;
  }
  statusEl.textContent = `Found ${res.count} comments. Rendering preview...`;
  // ambil data preview dari cache di content-script
  const preview = await sendMessageToActiveTab({ type: 'GET_CACHE_PREVIEW', limit: 100 });
  renderTable(preview?.rows || []);
  tableWrap.style.display = 'block';
  statusEl.textContent = `Found ${res.count} comments. Preview shows ${preview?.rows?.length || 0} rows.`;
  setExportEnabled(true);
});

btnCsv.addEventListener('click', async () => {
  await sendMessageToActiveTab({ type: 'EXPORT_FROM_CACHE', format: 'csv' });
  window.close();
});

btnJson.addEventListener('click', async () => {
  await sendMessageToActiveTab({ type: 'EXPORT_FROM_CACHE', format: 'json' });
  window.close();
});

function renderTable(rows) {
  tableBody.innerHTML = '';
  const frag = document.createDocumentFragment();
  rows.forEach((r) => {
    const tr = document.createElement('tr');
    const tdUser = document.createElement('td');
    const tdText = document.createElement('td');
    const tdTime = document.createElement('td');
    tdUser.textContent = r.username || '';
    tdUser.className = 'mono';
    tdText.textContent = r.text || '';
    tdText.className = 'truncate';
    tdTime.textContent = r.timestamp_display || r.timestamp_iso || '';
    tdTime.className = 'mono';
    tr.appendChild(tdUser);
    tr.appendChild(tdText);
    tr.appendChild(tdTime);
    frag.appendChild(tr);
  });
  tableBody.appendChild(frag);
}