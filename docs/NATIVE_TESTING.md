# Native Desktop Testing Procedure (v0.1.0)

Safe, disposable-file test plan for validating the installed TidyNest Windows app. **Never point TidyNest at real personal folders during testing.**

## 0. Prerequisites

- Install `tidynest_0.1.0_x64_en-US.msi` or `tidynest_0.1.0_x64-setup.exe` from the `tidynest-windows-bundles` CI artifact (see `docs/RELEASING.md`).
- If Windows Smart App Control blocks the installer or app (see "Smart App Control" below), stop and resolve that first — do not disable security settings.
- Create a sandbox root: `%TEMP%\tidynest-test\` with two subfolders: `source\` and `dest\`.

## 1. Populate disposable fixtures

Create these files inside `%TEMP%\tidynest-test\source\` (any small dummy content works — TidyNest reads metadata, not contents, except previews):

| File | Purpose |
|---|---|
| `photo.jpg`, `scan.png` | Images category |
| `clip.mp4` | Videos category |
| `song.mp3` | Audio category |
| `report.pdf`, `notes.txt` | Documents category |
| `bundle.zip` | Archives category |
| `setup.exe` (copy any small exe, e.g. `%TEMP%\tiny.exe`) | Installers category |
| `mystery.xyz` | Other category |
| `download.crdownload` | Must be **skipped** by scanner |
| `pinterest-photo.jpg` | Smart category → Pinterest |
| `Screenshot 2026-01-01.png` | Smart category → Screenshots |
| `obs recording.mp4` | Smart category → Screen Recordings |

Also create `source\subfolder\nested.txt` to verify recursive scanning.

## 2. First-run checks

- [ ] App launches; sidebar shows all pages; bee companion visible at bottom-left.
- [ ] Theme switch (Settings) applies light/dark/system correctly.
- [ ] No DEMO MODE badge (confirms native repository is active).

## 3. Folder & scan

- [ ] Settings → add `%TEMP%\tidynest-test\source` as watched folder; set as default.
- [ ] Scan completes; progress events do not freeze UI.
- [ ] All fixture files appear except `.crdownload`; `nested.txt` found (recursion).
- [ ] Categories populated correctly (Images/Videos/Audio/Documents/Archives/Installers/Other).
- [ ] Smart categories assigned where expected; `mystery.xyz` → Unknown Files.
- [ ] Restart app → library, favorites, settings, watched folders all persist (SQLite).

## 4. Library & previews

- [ ] Search finds files; `100%`-style wildcard input treated literally.
- [ ] Sort by name/size/date works; category filter works; grid/list toggle works.
- [ ] Favorite a file → persists after restart; Favorites page shows it.
- [ ] Preview image, video, audio, PDF — each renders or shows a clean error state, never crashes.
- [ ] Delete one fixture file externally → rescan → file disappears or shows missing state correctly.

## 5. Organize (the critical path)

- [ ] Organize page → select destination `%TEMP%\tidynest-test\dest` via folder picker (typed path is read-only in desktop mode — by design).
- [ ] Select files across categories → **Preview** shows proposed `dest\<Category>\<smart-category>\file` paths.
- [ ] Create a conflicting file at a proposed destination beforehand → preview shows "will be skipped" (skip mode) or "safe name" (rename mode) per Settings → duplicate handling.
- [ ] **Apply** → confirmation prompt → files physically move under `dest\`; verify in Explorer.
- [ ] History page shows the operation with per-file status; counts match.
- [ ] **Undo** the operation → files return to original paths; verify contents intact.
- [ ] Re-apply, then kill the app mid-operation (Task Manager) → relaunch → History shows recovered status, no duplicate/missing records.

## 6. Edge cases

- [ ] Point source at an inaccessible folder (e.g., `C:\System Volume Information` or a folder with denied ACL) → warning surfaced, app does not crash.
- [ ] Empty folder scan → clean empty state.
- [ ] Very long filenames → no layout breakage.

## 7. Cleanup

Delete `%TEMP%\tidynest-test\` entirely. Uninstall via Settings → Apps if desired.

## Smart App Control note (error 4551)

This machine has **Smart App Control = On** (`HKLM\...\CI\Policy\VerifiedAndReputablePolicyState = 1`). It blocks unsigned executables — including Rust build scripts — by cloud reputation, with **no per-app exemption**. Consequences:

- `cargo build`/`cargo test` locally will keep failing with os error 4551 — use CI instead.
- The **unsigned TidyNest installer/app may also be blocked** when launched. If so, the fix is code signing (SignPath Foundation is free for public OSS repos), not disabling SAC.
- Testing on a machine/VM where SAC is Off, or inside Windows Sandbox, are legitimate alternatives.
