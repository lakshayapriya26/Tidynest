# Releasing TidyNest

How to produce and publish a TidyNest release. `v0.1.0` has been published as a pre-release at [releases/tag/v0.1.0](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.0); this document also serves as the procedure for subsequent releases.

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
6. **Update README** — keep published release download links under **Install (Windows desktop app)** and clearly separate development CI artifact instructions under **Development builds (CI artifacts)**.

## Release verification checklist

Run this checklist for every release before announcing it. It exists to catch the failure mode where a tag, a CI artifact, and the published release describe different commits.

- [ ] **Release commit matches intended `main`** — confirm the commit the release is built from is the intended tip of `main` (`git rev-parse main` vs the CI run's head SHA).
- [ ] **Git tag points to that exact commit** — `git ls-remote --tags origin` and `git rev-parse <tag>^{}` must equal the release commit, not an ancestor.
- [ ] **CI passes on that commit** — the *Windows native build* run for the release commit is green (frontend tests, Rust tests, bundle build).
- [ ] **Attached installers were produced from that commit** — the `tidynest-windows-bundles` artifact was downloaded from the CI run on the release commit, and asset filenames match `tauri.conf.json` version/arch.
- [ ] **Release notes match the actual build** — test counts, feature list, and known limitations in `docs/RELEASE_NOTES.md` reflect the code at the release commit.

## Release checklist status (`v0.1.0`)

- [x] License file added — MIT (`LICENSE`, `package.json`, `Cargo.toml`).
- [x] `public/tidynest-dashboard.png` visually reviewed for private info (demo data only).
- [x] Decide signed vs unsigned release — `v0.1.0` published as an unsigned pre-release (SignPath Foundation remains optional for future signed releases).
- [x] Published [v0.1.0 pre-release](https://github.com/lakshayapriya26/Tidynest/releases/tag/v0.1.0) on tag `v0.1.0` (`9543a3d405e7f32a7c7594f3c756a3d09e3ce9fe`) with `tidynest_0.1.0_x64_en-US.msi` and `tidynest_0.1.0_x64-setup.exe`.
- [ ] Confirm native desktop behavior on real/disposable files per [NATIVE_TESTING.md](NATIVE_TESTING.md) (currently CI-verified only; reason `v0.1.0` is marked pre-release).

## Future automation (optional, not implemented)

A tag-triggered workflow (`on: push: tags: ['v*']`) could rebuild and publish via `gh release create` or `softprops/action-gh-release`. Not added yet because artifact-based manual release is sufficient for v0.1.0 and avoids auto-publishing unsigned binaries.
