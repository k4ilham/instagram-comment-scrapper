# Instagram Comment Scraper (Chrome Extension)

A Manifest V3 Chrome extension to scrape comments from Instagram posts and export to CSV/JSON.

## Install

1. Open Chrome → `chrome://extensions`
2. Enable `Developer mode`
3. Click `Load unpacked`
4. Select this folder (`instagram comment scrapper`)

## Usage

- Open an Instagram post page on desktop (e.g. `https://www.instagram.com/p/XXXXX/`).
- Click the extension icon.
- Click `Scrape Now` to collect comments and preview them in a table.
- Then choose `Export CSV` or `Export JSON` to download.

## Notes

- Instagram changes HTML structure often; selectors are heuristic and may need adjustments when the UI changes.
- Use the scraper according to Instagram’s terms and privacy policies. Only collect data you are allowed to access.
- Everything runs client-side in your browser; no external server involved.

## Structure

- `manifest.json` — MV3 configuration
- `popup.html` & `popup.js` — popup UI and interactions
- `content.js` — load and collect comments + export logic

---

Created by Ilham Maulana — https://ilhammaulana.id/