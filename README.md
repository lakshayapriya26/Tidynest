# TidyNest

**Your files. Their happy place.**

TidyNest is a file-browsing and organization interface with a browser demo and a Tauri desktop codebase. The browser build uses virtual sample records only; native filesystem operations remain pending compilation and desktop testing.

## The problem

Downloaded files accumulate across categories, making it difficult to find items or understand which files use the most storage. TidyNest presents files by category, highlights storage usage, and lets users preview an organization plan before applying it.

## Features

- Dashboard with storage totals, category breakdowns, recent files, and largest files.
- Library with category filtering, search, sorting, grid/list views, and favorites.
- Sources, Favorites, Storage, Organize, and History pages.
- Organize preview with source/destination paths, duplicate handling, and simulated apply/undo on demo records.
- Settings for theme, virtual watched folders, and organization preferences.
- Dark, light, and system theme preferences.

## Screenshot

The browser screenshot below shows the sample-data Dashboard. All records and values shown in the browser demo are illustrative.

![TidyNest browser demo dashboard](public/tidynest-dashboard.png)

## Technology

- React and TypeScript
- Vite
- Tailwind CSS 4
- Vitest
- Tauri 2 and Rust for the native desktop codebase
- SQLite schema in `migrations/`

## Architecture

```text
src/main.tsx
  └── src/App.tsx
       ├── AppShell and sidebar navigation
       ├── React pages and components
       ├── sampleRepository (browser demo data and simulated operations)
       └── appSettings (browser-local preferences)

src-tauri/
  ├── Rust scanner and command modules
  └── Tauri desktop configuration

migrations/
  └── SQLite schema
```

The browser pages use `sampleRepository`; they do not scan the computer or move actual files. Sample paths such as `/Downloads/photo_001.jpg` are virtual examples, not paths to a user's Downloads folder. Browser demo changes and preferences are stored locally by the browser for that demo.

The Rust scanner, folder-selection, safe-move, and undo code plus the SQLite schema are native preparation. Native compilation and desktop behavior have not been verified. Do not treat the browser demo as a native filesystem test.

## Local installation

Prerequisites:

- Node.js `^20.19.0` or `>=22.12.0` (Vite requirement)
- npm

From the project directory:

```sh
npm ci
npm run dev
```

Vite prints the local browser URL after startup.

## Development and checks

```sh
npm run dev       # Start the browser demo
npm test          # Run Vitest
npm run build     # Type-check and create the production bundle in dist/
npm run preview   # Serve the production bundle locally
npm run lint      # Run Oxlint
```

The Tauri scripts (`npm run tauri:dev` and `npm run tauri:build`) require a working native toolchain. On the current Windows environment, Windows Application Control has blocked Rust build executables with OS error 4551. Do not bypass that policy; native builds and tests remain pending.

## Browser demo limitations

- The demo uses `sampleRepository` and virtual sample records.
- It cannot browse, scan, preview, move, or delete files on the user's computer.
- Apply and Undo simulate changes to demo records only.
- Settings and demo changes are browser-local; they are not a shared cloud database.
- The `DEMO DATA` indicator is displayed in the browser app.

## Native desktop limitations

Native scanner and file-operation code is present, but has not been successfully compiled or tested on this Windows machine because of the Application Control block. Folder management, scanning, real file moves, and real-file undo must not be considered available or verified until the Tauri app can be built and tested safely with disposable files. The frontend is still connected to `sampleRepository`; it does not invoke the native commands or use SQLite.

## Windows native CI

`.github/workflows/windows-native.yml` runs the browser tests and build, Rust tests, and a Tauri Windows bundle build on GitHub-hosted Windows runners. It uploads bundle files as a short-lived workflow artifact and does not create a GitHub release. The workflow has not run yet; native compilation and tests remain unverified until a repository push or pull request runs it successfully.

The Tauri configuration uses a restrictive CSP, enables the asset protocol with an initially empty scope, and adds access only for folders explicitly selected in the desktop app. The main-window capability permits only the app's folder selection, scanner, move, and undo commands; it does not grant the frontend general filesystem-plugin access.

## GitHub preparation

The repository ignore rules exclude dependencies, build output, local environment files, private local databases, Vercel project state, and Rust build output. Review staged files and confirm that no credentials or personal data are included before publishing.

This workspace currently has no Git repository initialized. After reviewing the files, initialize and stage them explicitly:

```powershell
git init -b main
git add .gitignore .oxlintrc.json README.md index.html package.json package-lock.json postcss.config.js tailwind.config.js tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts vercel.json src public docs migrations src-tauri
git status --short
git diff --cached --check
```

After confirming the staged contents, create a GitHub repository and connect/push it:

```powershell
git remote add origin https://github.com/<OWNER>/tidynest.git
git commit -m "Prepare TidyNest for GitHub and Vercel"
git push -u origin main
```

These commands are instructions only; no Git repository, commit, remote, or push was created by this preparation.

## Vercel deployment

`vercel.json` configures the existing Vite app as a static deployment:

- Framework: Vite
- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `dist`
- Node.js version: `22.x` (22.12+) or `24.x`
- Environment variables: none required

To deploy, import the GitHub repository in Vercel, keep the project root at `.`, confirm the settings above, and deploy. Vercel will build and host the browser demo; it will not build the Tauri desktop application. Deployment has not been performed.

## Roadmap

1. Build the native Tauri app in an environment where Windows Application Control permits the approved Rust build.
2. Connect and validate the native scanner, SQLite repository, folder management, safe moves, and undo using disposable test files.
3. Keep the public browser demo sample-only and validate it after deployment.

## License

No project license has been specified yet. Add the license selected by the project owner before inviting others to reuse or redistribute this code.
