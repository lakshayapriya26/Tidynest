# TidyNest v0.1.2 — Preview Release

Preview release following v0.1.1, focused on a native folder-picker fix verified on Windows.

## What's new since v0.1.1

- **Folder-picker window parenting fix** — the native folder-selection dialog for watched folders (Settings → Watched Folders) and destination folders is now parented to the TidyNest window. Previously the dialog could open behind the app window or off-screen, which could make it appear that nothing happened and encourage repeated clicks that stacked multiple picker dialogs. Both the watched-folder and destination-folder pickers now open exactly one dialog in front of the application.

## Verification status

- 78 frontend tests passing (Vitest) and 44 Rust unit tests passing in CI on `windows-latest` (run on commit `071dc4f`).
- Production build (`tsc -b && vite build`) clean.
- Windows MSI and NSIS installers produced by CI.
- **Manually verified on Windows (VMware):** watched-folder and destination-folder pickers each open exactly one dialog, in front of the TidyNest window.

## Known limitations

- Windows x64 only; installers are unsigned (SmartScreen warning expected).
- Native crash recovery is covered by automated tests; an actual interrupted-operation crash has not yet been manually simulated on a live system.
- See the v0.1.1 and v0.1.0 notes below for the full feature list and limitations.

---

# TidyNest v0.1.1 — Preview Release

Preview release following v0.1.0, focused on undo reliability and crash-recovery hardening.

## What's new since v0.1.0

- **Undo reliability improvements** — clearer error reporting when a file is already back at its original location; human-readable undo error messages in History (raw errors preserved for debugging); per-item status badges distinguishing moved, undone, failed, and pending files; and explicit filename-collision hints in the organize preview showing the original and renamed destination names.
- **Crash-recovery hardening** — filesystem existence checks now distinguish genuinely missing files from access errors, so operations interrupted mid-run remain pending and retry on next launch instead of being misclassified as missing.

## Verification status

- 78 frontend tests passing (Vitest), including SQLite persistence and crash-recovery suites.
- 44 Rust unit tests passing in CI on `windows-latest`.
- Production build (`tsc -b && vite build`) clean.
- Windows MSI and NSIS installers produced by CI.

## Known limitations

- Windows x64 only; installers are unsigned (SmartScreen warning expected).
- Native crash recovery is covered by automated tests; an actual interrupted-operation crash has not yet been manually simulated on a live system.
- See the v0.1.0 notes below for the full feature list and limitations.

---

# TidyNest v0.1.0 — First Public Release

First public release of TidyNest, a local-first Windows desktop file organizer with a browser demo.

## Highlights

- Complete UI redesign: warm cream/sage/blush theme, sidebar navigation with bee companion, consistent design across all pages.
- Dashboard with storage stats, category breakdown chart, recent and largest files.
- File library with grid/list views, search (with literal wildcard handling), sorting, category filters, and favorites.
- Dedicated Images and Videos category pages; Sources browser; Storage breakdown; Favorites collection.
- Organize workflow: select files → preview proposed destinations → confirm → apply → undo from History.
- Safe file moves: no overwrites, automatic `name (2).ext` conflict resolution, per-file skip option, symlink and path-traversal protection.
- Smart categorization from filenames (Stock Images, Screenshots, Screen Recordings, PDFs, etc.) with per-file overrides.
- File previews for images, video, audio, and PDF.
- Local SQLite persistence for files, favorites, settings, watched folders, and operation history.
- Automatic recovery of operations interrupted by crashes or shutdowns.
- Undo reliability improvements: distinct, honest error reporting when a file is already back at its original location; human-readable undo error messages in History (raw errors preserved for debugging); per-item status badges distinguishing moved, undone, failed, and pending files; and explicit filename-collision hints in the organize preview showing the original and renamed destination names.
- Crash-recovery hardening: filesystem existence checks now distinguish genuinely missing files from access errors, so interrupted operations remain pending and retry on next launch instead of being misclassified as missing.
- Light, dark, and system themes.
- Browser demo mode with virtual sample data (no real file access).

## Verification status

- 78 frontend tests passing (Vitest), including SQLite persistence and crash-recovery suites.
- 44 Rust unit tests passing in CI on `windows-latest`.
- Production build (`tsc -b && vite build`) clean.
- Native desktop runtime behavior is being validated; see Known limitations.

## Install

Windows MSI and NSIS installers are produced by the *Windows native build* CI workflow and published on the [TidyNest v0.1.0 GitHub pre-release](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.0) (with CI builds also available in the `tidynest-windows-bundles` workflow artifact). See README → Install.

## Known limitations

- Windows x64 only; no macOS/Linux builds yet.
- Installers are unsigned by default → Windows SmartScreen warning expected. Optional SignPath code signing is configured in CI.
- Smart categorization uses filename heuristics; ambiguous files use generic categories and can be overridden manually.
- Video/audio previews depend on OS codecs.
- Organize moves files rather than copying; all operations are undoable.
- Locally compiled Rust binaries may be blocked by Windows Application Control (OS error 4551) on managed machines — use the CI-built installers.
- Licensed under MIT; see `LICENSE`.

## Coming next

- Code signing and trusted installer distribution, subject to free signing eligibility and approval.
- macOS/Linux builds.
- Additional smart-category signals.
