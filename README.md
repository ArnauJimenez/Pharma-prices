# Irish Medication Prices

An Expo app for comparing curated Irish medication price examples, estimating generic price differences and monthly out-of-pocket costs, and saving checks locally.

**Live production app:** [https://ie-pharma-prices.vercel.app](https://ie-pharma-prices.vercel.app)

## Requirements

- Node.js and npm
- Expo Go on Android compatible with SDK 58

## Run the app

```powershell
npm install
npm start
```

Use `npm run web` for the web app, or `npm run android` / `npm run ios` for native targets.

## Build and deploy the web app

```powershell
npm ci
npm run build:web
```

The static Expo export is written to `dist/`, including route HTML, client bundles, SQLite's WASM asset, and Expo's route manifest at `_expo/.routes.json`. The included `vercel.json` configures this build/output directory, clean URLs for exported routes, a client-side fallback for unmatched app routes, and the response headers needed by SQLite Web:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: credentialless`

The production app is available at [https://ie-pharma-prices.vercel.app](https://ie-pharma-prices.vercel.app). Use Vercel CLI or connect the repository to Vercel for future production deployments; the local build command does not publish. Other static hosts must serve the same headers and provide an SPA fallback to `index.html`. The Metro middleware headers are for local development; production hosting must apply its own response headers.

The production site must use HTTPS for camera access (localhost is also allowed during development). OCR downloads its worker, WASM core, and English language data from jsDelivr on first use; `credentialless` allows these cross-origin resources while retaining SQLite Web isolation. SQLite data is stored in browser-managed storage and can be affected by browser privacy settings or storage clearing. The project exports a web app but does not currently configure a PWA manifest, service worker, offline caching, or install prompt.

## Verify the project

```powershell
npm run lint
npm run typecheck
npm test
npm run build:web
```

## Data and estimates

- `src/data/medications.ts` contains illustrative reference examples in EUR, generic-price examples, and the dataset date. Values are not official or live prices.
- `src/services/pricing.ts` contains the deterministic search, comparison, generic-saving, and monthly payment-scheme functions. Price comparisons use a 5% around-reference band. Default DPS and Medical Card assumptions match the [HSE DPS monthly cap](https://www2.hse.ie/services/schemes-allowances/drugs-payment-scheme/card/) and [HSE prescription charges](https://www2.hse.ie/services/schemes-allowances/medical-cards/about-the-medical-card/prescription-charges/); calculation rules can be overridden. Monthly estimates cover the selected medication only, not a household total.
- The Compare screen keeps manual search and adds browser barcode scanning with `html5-qrcode` plus package-image OCR with `tesseract.js`. Barcode matching uses exact optional EAN values in the local dataset; only the Nurofen 200 mg, 24-tablet example currently has an [EAN](https://www.chemist.net/nurofen-200mg-tablets-24s-pd-1208). OCR matches recognized brand, ingredient, strength, and pack text in the browser; unmatched captures fall back to manual search. Camera access needs HTTPS or localhost, and OCR downloads the English language model when first used.
- Comparisons are stored on-device in SQLite and can be exported as JSON from the Info tab.

## CV-ready project summary

- **English:** Built an Irish medication price-comparison web app with manual search and camera-assisted barcode scanning; package-image OCR provides a text fallback. Matching local catalogue entries show illustrative price comparisons, generic savings, and DPS/Medical Card monthly cost estimates.
- **Español:** Desarrollé una aplicación web para comparar precios de medicamentos en Irlanda, con búsqueda manual y lectura de códigos de barras mediante la cámara; el OCR de imágenes del envase ofrece una alternativa por texto. Las coincidencias del catálogo local muestran comparativas de precios orientativas, ahorro estimado con genéricos y costes mensuales estimados para DPS y Medical Card.

**Disclaimer:** Benchmark/reference prices and savings estimates are informational only, not medical or pharmacy dispensing advice. Confirm prices, availability, eligibility, and any substitution with a pharmacist or prescriber.
