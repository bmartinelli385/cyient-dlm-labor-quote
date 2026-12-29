# Cyient DLM — Electronics & Box Build Labor Quoting Tool

Self-contained Windows desktop executable (`.exe`) + React 19 + TypeScript + Tailwind CSS v4 + SheetJS application that digitizes and modernizes `Labor_Quote_Sheet_REV_3.8.4.xlsm`.

Includes:
- **Full PCBA Calculation Engine** (24 departments across Control + up to 8 Quote/Kit tiers, Wright's learning curve, IPC Class 1–3, Traceability 0–4, Complexity 1–5, Mfg Overhead, and NRE with 10% markup)
- **Three-Layer Difficulty & Process Standards System** (editable base process times & department matrices, saved difficulty presets replacing legacy Excel macros, and per-quote overrides with amber diff highlighting)
- **Revamped Multi-Level Mechanical / Box Build & Mechanical NRE** (`Box / Enclosure`, `A-Level`, `B-Level`, `Cable / Harness`, custom sub-assemblies, setup + run minutes per op, BOM auto-suggest, work instruction doc tiers, and mechanical fixtures)
- **BOM Upload & 3-Tier Component Classifier** (`.xlsx`/`.xls`/`.csv`/`.tsv`, messy title-block header detection, multi-level BOM support, `"AR"` chemicals, X-Ray/fine-pitch/TH routing flags, local learned MPN cache, offline EMS heuristics, and Go-proxied DigiKey v4 / Mouser v1 / FindChips web fallback)
- **Quote Library, Revision Snapshots, 3-Way What-If Comparison, 5-Sheet Excel Export & Print/PDF Reports**

## Build the Self-Contained `.exe` Locally (Windows)

### Prerequisites
- [Node.js 22+](https://nodejs.org/)
- [Go 1.22+](https://go.dev/dl/)

### Build Steps (PowerShell)
```powershell
git clone https://github.com/bmartinelli385/cyient-dlm-labor-quote.git
cd cyient-dlm-labor-quote
npm install
npm run build:exe:win
```

Output:
- `release\Cyient-DLM-Labor-Quote.exe` — Single-file self-contained Windows x64 GUI executable.

### Build Steps (macOS / Linux / Git Bash)
```bash
npm install
npm run build:exe
```
> Note: `desktop/web/` is populated automatically by `build-exe.sh` / `build-exe.ps1` from `dist/` before running `go build`.

## Running the `.exe`
Copy `release\Cyient-DLM-Labor-Quote.exe` to any local folder or shared network drive and double-click it:
- Opens in a dedicated Microsoft Edge / Chrome app window (zero console window, zero runtime dependencies).
- Creates a portable `cyient-quote-data\` folder next to the `.exe`:
  - `cyient-quote-data\quotes.json` — saved quotes, statuses, and revision snapshots
  - `cyient-quote-data\standards.json` — process times, department rates, complexity/IPC/traceability matrices, Mechanical catalog, difficulty presets, and branding
  - `cyient-quote-data\part-cache.json` — learned MPN classifications from manual edits or API hits
  - `cyient-quote-data\api-config.json` — local DigiKey v4 / Mouser v1 / FindChips settings (never bundled into the `.exe` or committed to git)

## Configuring Live Part Lookup APIs
Open **Standards & Settings → API Keys & Part Cache**:
1. **DigiKey Product Information API v4**: Register an app on the DigiKey Developer Portal, enter your `Client ID` and `Client Secret`, toggle Sandbox if testing, and click **Test DigiKey Connection**.
2. **Mouser Search API v1**: Paste your Mouser Search API Key and click **Test Mouser Connection**.
3. **FindChips Web Fallback**: Best-effort fallback when APIs miss or are unconfigured. Gracefully skips blocked/bot-gated responses without attempting to bypass them.

All API calls are proxied through the local Go desktop server so browser CORS restrictions never interfere. When running without the `.exe` (pure `npm run dev`), the app runs in Browser Mode using `localStorage` and offline heuristics + local cache.

## Rev 3.8.4 Formula Fixes Applied
Compared against `Labor_Quote_Sheet_REV_3.8.4.xlsm`:
1. **SMT Print sides check**: Uses `# of sides` (`1` or `2`) instead of `SMT Complexity`.
2. **Test / Programming Cost column**: Sums dollar cost of `Test - Programming`, `Test`, and `Flying Probe` for each tier independently (rather than minutes or the Control column).
3. **Consistent Traceability columns**: Applies `trace.stockroom` to `Stockroom` and `trace.ssWaveCc` to `Selective Solder` uniformly across Control and all volume tiers.
4. **Mechanical auto-linkage**: Fixes broken `VLOOKUP`/`SUM` ranges in `Mechanical (under development)` and automatically rolls multi-level run minutes + amortized lot setup into the `Mechanical / Box Build` department row.
5. **Division-by-zero & lookup safety**: Safely guards `panelQty`, `kitQty`, `boardAreaMm2`, and wash-basket capacity so incomplete quotes never produce `#DIV/0!` or `#N/A`.

## Development & Tests
```bash
npm run dev      # Start Vite dev server
npm test         # Run Vitest unit tests (quote engine + BOM classifier)
npm run build    # Type-check with tsc -b and build production bundle
```
