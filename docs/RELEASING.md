# Releasing TidyNest

How to produce and publish a TidyNest release. Nothing in this document has been executed yet — it is the procedure to follow for v0.1.0 and later.

## What CI already produces

Every push/PR run of `.github/workflows/windows-native.yml` on `windows-latest`:

1. Runs frontend tests (`npm test`) and the production build.
2. Runs Rust tests (`cargo test --locked`).
3. Builds the Tauri Windows bundles (`npm run tauri:build`) and uploads them as the **`tidynest-windows-bundles`** workflow artifact (retention: **14 days**).

Artifact contents — the zip extracts to `msi/` and `nsis/` at its root (built from `src-tauri/target/release/bundle/`):

- `msi/tidynest_<version>_x64_en-US.msi` — Windows Installer package
- `nsis/tidynest_<version>_x64-setup.exe` — NSIS self-contained installer

For v0.1.0 the expected names are `tidynest_0.1.0_x64_en-US.msi` and `tidynest_0.1.0_x64-setup.exe` (Tauri derives names from `productName`, `version`, and arch in `src-tauri/tauri.conf.json`).

If SignPath is enabled (`SIGNPATH_ENABLED=true` plus `SIGNPATH_API_TOKEN` secret and the `SIGNPATH_*` vars), the same artifact contains Authenticode-signed binaries; otherwise they are unsigned.

## Manual release procedure (v0.1.0)

1. **Confirm green CI** — the latest `main` run of *Windows native build* must pass all steps.
2. **Download the artifact** — Actions → latest successful run → Artifacts → `tidynest-windows-bundles` → extract.
3. **Verify signatures (if signed)** — on Windows, check each file's *Digital Signatures* tab shows a valid signature before publishing.
4. **Create the GitHub Release** — repo → Releases → *Draft a new release*:
   - Tag: `v0.1.0` (must match `version` in `src-tauri/tauri.conf.json` and `package.json`)
   - Title: `TidyNest v0.1.0`
   - Notes: paste `docs/RELEASE_NOTES.md`
   - Attach both installer files (MSI and NSIS `.exe`).
5. **Publish** — only after the license file exists and the screenshot privacy review is done.
6. **Update README** — replace the artifact-based install instructions with the release download links.

## Before the first release, resolve

- [x] License file added — MIT (`LICENSE`, `package.json`, `Cargo.toml`).
- [ ] `public/tidynest-dashboard.png` visually reviewed for private info.
- [ ] Decide signed vs unsigned release (SignPath Foundation is free for OSS; requires org/project setup and secrets — owner action).
- [ ] Confirm native desktop behavior on real files (currently CI-verified only).

## Future automation (optional, not implemented)

A tag-triggered workflow (`on: push: tags: ['v*']`) could rebuild and publish via `gh release create` or `softprops/action-gh-release`. Not added yet because artifact-based manual release is sufficient for v0.1.0 and avoids auto-publishing unsigned binaries.
