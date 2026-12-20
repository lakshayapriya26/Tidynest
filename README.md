# TidyNest

**Your files. Their happy place.**

TidyNest is a desktop file organizer for Windows. It scans folders you choose, sorts files into categories, previews an organization plan, and moves files only after explicit confirmation — with undo for every operation. A browser demo with sample data is also available.

## Live Demo

🌐 **Live Browser Demo**

[Open TidyNest Live Demo](https://tidynest-ruby.vercel.app/)

Explore the TidyNest interface directly in your browser without installing the Windows application.

**Important:** The browser demo uses sample data and browser storage. It is not the native Windows desktop application and does not organize users' real files.

For real file organization, download the Windows desktop application from the [v0.1.2 GitHub Release](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.2).

## Features

- **Dashboard** — total files, storage used, category count, largest file, and a storage-by-category breakdown.
- **Library** — all scanned files in grid or list view, with search, sorting, category filters, and favorites.
- **Category pages** — dedicated Images and Videos views.
- **Sources** — browse where your files came from (website/browser metadata where available).
- **Favorites** — quick access to starred files.
- **Storage** — per-category storage breakdown and largest files.
- **Organize** — select files, preview proposed destinations, resolve duplicates (rename or skip), apply with confirmation, and undo from History.
- **Smart categories** — filename-based sub-classification (e.g. Stock Images, Screenshots, Screen Recordings, PDFs) with per-file overrides.
- **History** — every apply/undo operation with per-file status; interrupted operations are recovered automatically on next launch.
- **Previews** — image, video, audio, and PDF previews for scanned files.
- **Settings** — light/dark/system theme, watched folders, default destination, duplicate handling, and confirmation preferences.
- **Local-first** — all data stays on your machine in a local SQLite database. No accounts, no cloud sync, no telemetry.

## Screenshot

The screenshot below shows the browser demo Dashboard with sample data. All records and values shown are illustrative.

![TidyNest browser demo dashboard](public/tidynest-dashboard.png)

## Install (Windows desktop app)

TidyNest **v0.1.2** is a **public preview release** (not a stable production release yet). Download the Windows 10/11 x64 installers from the [TidyNest v0.1.2 GitHub Release](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.2):

- **NSIS installer (recommended for most users):** [Download NSIS installer (`tidynest_0.1.2_x64-setup.exe`)](https://github.com/lakshayapriya26/Tidynest/releases/download/v0.1.2/tidynest_0.1.2_x64-setup.exe) — self-contained `.exe` setup wizard for quick installation.
- **MSI package:** [Download MSI (`tidynest_0.1.2_x64_en-US.msi`)](https://github.com/lakshayapriya26/Tidynest/releases/download/v0.1.2/tidynest_0.1.2_x64_en-US.msi) — standard Windows Installer package, useful if you prefer `.msi` deployment.

Published SHA-256 checksums (also listed on the release page):

- `tidynest_0.1.2_x64-setup.exe` — `e6ff0f25347b7a5f710f558ce483232ea37a97c4f8c0d3bfb277b59283d4394f`
- `tidynest_0.1.2_x64_en-US.msi` — `212c7b193c1293ccb4e039809ba16c322631aafd248b63467906de9f4f82b4eb`

To install:

1. Download **one** of the installers above (or inspect all release notes and files on the [v0.1.2 release page](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.2)).
2. Double-click the downloaded installer and follow the setup prompts.
3. Launch **TidyNest** from the Start menu.

> **Unsigned installer warning:** TidyNest installers are currently **unsigned** (see [Code signing](#code-signing-and-windows-application-control)). Windows SmartScreen may display a warning, and **Smart App Control** or **organization-managed security policies** (such as WDAC/AppLocker) may block execution. Download installers only from the [official v0.1.2 GitHub release](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.2) and verify their SHA-256 checksums before running them. See [PRIVACY.md](PRIVACY.md) before installing.

Requirements: Windows 10/11 x64. The desktop app is not published for macOS or Linux yet. To explore the interface without installing on Windows, see the [Browser demo](#browser-demo) below (sample data only; **not** the native Windows desktop application).

### Development builds (CI artifacts)

For unreleased development builds from `main` or pull requests, installers are attached to the **`tidynest-windows-bundles`** artifact on the latest successful *Windows native build* workflow run (14-day retention; see [docs/RELEASING.md](docs/RELEASING.md) for the release procedure):

1. Open the repository's **Actions** tab and open the latest successful *Windows native build* run.
2. Download the `tidynest-windows-bundles` artifact and extract it.
3. In the extracted folder, use either:
   - `msi/tidynest_0.1.2_x64_en-US.msi` — double-click to run the installer wizard, or
   - `nsis/tidynest_0.1.2_x64-setup.exe` — run the setup executable and follow the prompts.

## Browser demo

The same frontend runs in any modern browser with virtual sample records — useful for evaluating the interface without installing anything.

Prerequisites: Node.js `^20.19.0` or `>=22.12.0`, npm.

```sh
git clone https://github.com/<OWNER>/tidynest.git
cd tidynest
npm ci
npm run dev
```

Open the URL Vite prints. The browser demo is **not** the native Windows desktop application and cannot access real files; a **DEMO MODE** badge is shown in the app.

## Development and checks

```sh
npm run dev       # Start the browser demo
npm test          # Run Vitest (78 tests)
npm run build     # Type-check and create the production bundle in dist/
npm run preview   # Serve the production bundle locally
npm run lint      # Run Oxlint
npm run tauri:dev # Run the desktop app in dev mode (requires Rust toolchain)
npm run tauri:build # Build the Windows installers locally
```

Rust tests run in CI: `cargo test --locked --manifest-path src-tauri/Cargo.toml` (44 tests on `windows-latest`).

## Architecture

```text
src/main.tsx
  └── src/App.tsx
       ├── AppShell, Sidebar (with bee companion), pages
       ├── components/ (dashboard, library, preview, ui)
       ├── lib/ (appSettings, smartCategories, organization)
       ├── data/
       │    ├── repository.ts        — picks native vs demo repository
       │    ├── NativeFileRepository — SQLite + Tauri commands (desktop)
       │    └── sampleRepository     — virtual demo data (browser)
       └── types/

src-tauri/src/
  ├── scanner/      — recursive folder scanner with warnings/progress
  ├── categorization/ — extension + filename-based classification
  ├── commands/     — folder selection, safe moves, undo, path checks
  └── lib.rs        — Tauri setup, SQLite migrations, command registry

migrations/         — SQLite schema (embedded into the app at build time)
```

On desktop, `NativeFileRepository` persists files, favorites, watched folders, settings, and operation history in `sqlite:tidynest.db`. In the browser, `sampleRepository` serves virtual records and nothing touches the filesystem.

## Privacy

TidyNest is local-first: it makes no network requests, has no accounts, and collects no telemetry. File access is limited to folders you explicitly select. See [PRIVACY.md](PRIVACY.md) for the full statement.

## Known limitations

- **Windows only** — macOS and Linux builds are not produced yet.
- **Unsigned installers by default** — expect a SmartScreen prompt (see below).
- **Smart categories are filename heuristics** — ambiguous files fall back to generic labels; you can override the smart category per file in Organize.
- **Video/audio previews depend on OS codecs** — unsupported or corrupt files show an error state instead of crashing.
- **Organize moves files; it does not copy.** Every apply is recorded and undoable from History, and operations interrupted mid-run are reconciled on next launch.
- **Browser demo is sample-data only** — it never touches real files.

## Code signing and Windows Application Control

The CI workflow supports optional code signing through [SignPath Foundation](https://signpath.org) (free for open source). When the `SIGNPATH_ENABLED` repository variable is `true` and a `SIGNPATH_API_TOKEN` secret is configured, the workflow signs the app binary first, then the MSI and NSIS installers, and verifies Authenticode signatures before upload. Each signing request requires manual approval in the SignPath dashboard. Without it, artifacts are unsigned.

On managed Windows machines, **Windows Application Control (WDAC/AppLocker) may block locally compiled Rust binaries** (OS error 4551). Do not disable these policies; use the CI-built installers instead. Local `cargo` builds may fail for the same reason.

## CI

`.github/workflows/windows-native.yml` runs on every push and pull request:

- Frontend tests (`npm test`) and production build
- Rust tests (`cargo test --locked`) on `windows-latest`
- Tauri Windows bundle build (unsigned, or SignPath-signed when enabled)
- Uploads `tidynest-windows-bundles` as a workflow artifact (14-day retention); no GitHub Release is created automatically

## License

[MIT](LICENSE) © 2026 lakshayapriya26. See [LICENSE](LICENSE) for the full text.
