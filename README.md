# Suomi Practice — Offline Finnish iPhone PWA

A 100% offline-capable Progressive Web App (PWA) for iPhone designed for practicing Finnish dialogue exchanges, grammar patterns, and key expressions.

## Features
- **3 Practice Modes**:
  1. **EN → FI Recall**: Shows English Question → reveal Finnish → shows English Answer → reveal Finnish.
  2. **FI → Partner Recall**: Randomly shows Question or Answer in Finnish, with an anytime **Show English** toggle, and reveals the other half.
  3. **Situation Roleplay**: Describes the situation in English; you build the exchange, then reveal and check.
- **Smart Progression**:
  - Pick by **Subject**, **Category**, or **Random**.
  - Completes **3 exchanges** on the current subject, then automatically switches to another random subject in the **same category**.
- **Many-to-Many Key Points**:
  - Grammar patterns and expressions are linked to all relevant exchanges and browsable in the **Key Points** tab.
- **100% Offline**:
  - Service Worker caches the entire app and `data/content.json`.
  - You can also import an updated `.json` file anytime from the **Data** tab using the iPhone Files app.

## How to Install on iPhone (from Windows, no Mac required)
1. Host this folder on any static HTTPS host (e.g., **GitHub Pages**, **Cloudflare Pages**, or **Netlify** — all free).
   *(Note: iOS Safari requires HTTPS for Service Workers / offline caching to activate, except on `localhost`.)*
2. Open the URL in **Safari** on your iPhone.
3. Tap the **Share** button → **Add to Home Screen**.
4. Open **Suomi** from your Home Screen once while online so it caches everything. After that, you can turn on Airplane Mode and use it 100% offline anytime!

## Local Testing on Windows
Run a local web server in this directory:
```powershell
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.
