# Irish Medication Prices

An Expo app for comparing curated Irish medication price examples, estimating generic price differences and monthly out-of-pocket costs, and saving checks locally.

**Live production app:** [https://ie-pharma-prices.vercel.app](https://ie-pharma-prices.vercel.app)

<p align="center">
  <a href="https://ie-pharma-prices.vercel.app">
    <img src="docs/live-demo-qr.svg" alt="Scan to open the live Irish Medication Prices demo" width="220">
  </a>
</p>

## Requirements

- Node.js and npm
- Expo Go on Android compatible with SDK 58

## Run the app

```powershell
npm install
npm start
```

Use `npm run web` to start the browser app, or `npm run android` / `npm run ios` for native targets.

## Build and deploy the web app

```powershell
npm ci
npm run build:web
```

The static Expo export is written to `dist/`, including route HTML, client bundles, and SQLite's WASM asset. The included `vercel.json` configures this output directory, clean URLs for exported routes, a client-side fallback for unmatched app routes, and the response headers needed by SQLite Web:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: credentialless`

The production app is available at [https://ie-pharma-prices.vercel.app](https://ie-pharma-prices.vercel.app). Deploy with `npx vercel --prod` or connect the repository to Vercel; the local build command does not publish. Other static hosts must serve the same headers and provide an SPA fallback to `index.html`. The Metro middleware headers are for local development; production hosting must apply its own response headers.

The production site must use HTTPS for camera access (localhost is also allowed during development). OCR downloads its worker, WASM core, and English language data from jsDelivr on first use; `credentialless` allows these cross-origin resources while retaining SQLite Web isolation. SQLite data is stored in browser-managed storage and can be affected by browser privacy settings or storage clearing. The project exports a web app but does not currently configure a PWA manifest, service worker, offline caching, or install prompt.

## Verify the project

Run these checks from the repository root:

```powershell
npm run lint
npm run typecheck
npm test
npm run build:web
```

`npm test` runs the Vitest unit tests. The web build writes generated files to `dist/`; do not commit that output.

## Data and estimates

- `src/data/medications.ts` contains illustrative reference examples in EUR, generic-price examples, and the dataset date. Values are not official or live prices.
- `src/services/pricing.ts` contains the deterministic search, comparison, generic-saving, and monthly payment-scheme functions. Price comparisons use a 5% around-reference band. Default DPS and Medical Card assumptions match the [HSE DPS monthly cap](https://www2.hse.ie/services/schemes-allowances/drugs-payment-scheme/card/) and [HSE prescription charges](https://www2.hse.ie/services/schemes-allowances/medical-cards/about-the-medical-card/prescription-charges/); calculation rules can be overridden. Monthly estimates cover the selected medication only, not a household total.
- The Compare screen keeps manual search and supports browser barcode scanning with ZXing plus the native `BarcodeDetector` API when available. Package-image OCR uses `tesseract.js`. Barcode matching uses optional EAN values in the local dataset; test codes are Nurofen 200 mg/24 tablets (`5000167056549`) and Brupro Max 400 mg/24 tablets (`5390387373213`). Decoded unmatched codes are shown for manual search. Camera access needs HTTPS or localhost, and OCR downloads the English language model when first used.
- Comparison history is stored locally in SQLite on the current device and can be exported as JSON from the Info tab. The History tab supports search and deletion, and summarizes positive cumulative savings against reference prices across all saved comparisons; prices above reference do not offset savings. Browser storage can be lost if site data is cleared or restricted.

## CV-ready project summary

- **English:** Built an Irish medication price-comparison web app with manual search and camera-assisted barcode scanning; package-image OCR provides a text fallback. Matching local catalogue entries show illustrative price comparisons, generic savings, and DPS/Medical Card monthly cost estimates.
- **Español:** Desarrollé una aplicación web para comparar precios de medicamentos en Irlanda, con búsqueda manual y lectura de códigos de barras mediante la cámara; el OCR de imágenes del envase ofrece una alternativa por texto. Las coincidencias del catálogo local muestran comparativas de precios orientativas, ahorro estimado con genéricos y costes mensuales estimados para DPS y Medical Card.

**Disclaimer:** Benchmark/reference prices and savings estimates are informational only, not medical or pharmacy dispensing advice. Confirm prices, availability, eligibility, and any substitution with a pharmacist or prescriber.
