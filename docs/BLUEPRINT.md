# TidyNest — Product & Architecture Blueprint

Your files. Their happy place.

This document covers the ten items you asked for. Every decision has a short "why" so you can learn from it. Nothing here goes beyond the features you listed; where I found a real decision you need to make, it's marked Decision.

## 1. Product Requirements Document (PRD)

**Product:** TidyNest, a local-first desktop app that organizes a user's Downloads folder.

**Problem:** Downloads folders fill with mixed files (images, footage, audio, plugins, PDFs, ZIPs). Finding and previewing them is slow, and nobody knows how much space each type uses.

**Target user:** A creator or student who downloads many resources (you, first). Later, anyone with a messy Downloads folder.

### Goals

- See everything in one place with real visual previews.
- Understand storage usage by category.
- Reorganize safely, with full control and undo.

### Non-goals (for now)

- No cloud sync, accounts, or uploading of any file.
- No automatic deletion, ever.
- No guessing where an old file came from.
- No mobile app.

### Success criteria for the MVP

- Scan a folder of 5,000+ files without freezing the UI.
- Every file lands in exactly one category.
- Image, video, audio and PDF previews work.
- A move can be previewed, applied and undone without losing or overwriting any file.

### Core principles

1. Local-first: files and database stay on the machine.
2. Safe by default: nothing changes on disk until the user confirms.
3. Honest data: if the source of a file is unknown, the app says "Unknown".

## 2. Complete Feature List

Organized by priority. P0 is the MVP, P1 completes the product you described, P2 is the future extension.

| # | Feature | Details | Priority |
|---|---------|---------|----------|
| 1 | Folder selection | User picks the Downloads folder; app remembers it | P0 |
| 2 | Scanner | Walks the folder, reads name, extension, size, dates; skips incomplete downloads | P0 |
| 3 | Categorization | Images, Videos, Audio, Documents, Editing Assets and Plugins, Archives, Installers, Other | P0 |
| 4 | Dashboard | Total files, total storage, storage per category, recent files, largest files, category overview | P0 |
| 5 | File browser | Grid and list of files with name, extension, size, date | P0 |
| 6 | Search, sort, filter | Search by name; sort by name, size, date; filter by category and source | P0 |
| 7 | Open in default app | One click opens the file | P0 |
| 8 | Image thumbnails | Visual grid | P0 |
| 9 | Audio playback | MP3 and other audio | P1 |
| 10 | Video thumbnails and playback | Thumbnail preview plus player | P1 |
| 11 | PDF preview | First-page preview | P1 |
| 12 | Favorites | Star a file; stored in the database | P1 |
| 13 | Storage analytics | Per-category storage, percentages, total, largest files | P1 |
| 14 | Source collections | Pinterest, Chrome Downloads, Other websites; website and browser tracked separately; "Unknown" for files without metadata | P1 |
| 15 | Organize preview | Show exactly which files move where, before applying | P1 |
| 16 | Safe move | Never overwrite; duplicate names get a numeric suffix | P1 |
| 17 | Operation history and undo | Log of moves; undo for supported moves | P1 |
| 18 | Light and dark modes | Lavender-themed | P1 |
| 19 | Vercel browser demo | Separate site, sample data only | P1 |
| 20 | Chrome extension (Manifest V3) | Captures website URL, referrer, filename and download info for future downloads | P2 |

## 3. Technical Architecture

### The big picture

Tauri 2 gives you two halves in one app:

- **Frontend (React + TypeScript + Tailwind, built with Vite):** everything the user sees. It runs inside the operating system's built-in webview.
- **Backend (Rust):** the part allowed to touch the file system. The frontend asks it to do things by calling commands.

**Why Tauri instead of Electron?** Tauri apps are much smaller and use less memory, and its permission system forces you to declare exactly what the app may access. That fits a privacy-first product. The cost: some backend code is Rust. I'll keep the Rust small and explain every piece.

### Where each responsibility lives

| Job | Where | Why |
|-----|-------|-----|
| Scan folders, read file metadata | Rust command | Fast, and the only layer allowed to read the disk broadly |
| Move files, undo moves | Rust commands | Safety rules (no overwrite) must be enforced where the move actually happens, not only in the UI |
| Store file records, favorites, history | SQLite | Instant search, sort and filter without rescanning |
| Show UI, filters, state | React | Normal frontend work |
| Image preview | Frontend, loading the file through Tauri's asset protocol | No copying files, no uploads |
| Video thumbnail | Frontend: load video in a hidden element and capture a frame | Avoids bundling a video tool in the MVP |
| PDF preview | Frontend with the pdf.js library | Renders first page locally |
| Audio and video playback | HTML audio and video elements | Built in |
| Open in default app | Tauri's opener plugin | Standard, safe API |

### Data flow for a scan

1. User picks a folder (native dialog).
2. React calls the Rust command scan_folder(path).
3. Rust walks the folder, skips incomplete downloads, classifies each file by extension, and returns the records.
4. Records are saved into SQLite (updating existing rows, never wiping favorites).
5. React reads from SQLite to show the dashboard and browser.

### Key decisions explained

- **Categorize by file extension.** Simple, predictable and fast. An extension_rules table maps extensions to categories, so rules are data, not code.
- **"Editing Assets and Plugins" is the one fuzzy category** (DaVinci Resolve plugins, LUTs, presets). In the MVP it is matched by specific extensions. **Decision:** you'll tell me which extensions you actually have (for example .drx, .cube, .drfx), and we'll fill the table from your real files.
- **Incomplete downloads:** skip files ending in .crdownload, .part, .tmp, .download, and similar.
- **Source tracking:** a file's source lives in a separate table. No row means Unknown. The scanner never writes a source. Only a trusted metadata capture (the future Chrome extension) can.
- **Database access:** use Tauri's official SQL plugin so SQLite lives in the app's own data folder.
- **Web demo vs desktop app:** the React UI is shared, but the data layer sits behind a small interface (FileRepository). The desktop uses the real SQLite version; the Vercel demo uses a sample-data version. That is how one codebase serves both without the demo ever touching real files.

### Future Chrome extension

A Manifest V3 extension can listen to downloads and record URL, referrer and filename. **Decision for later:** how it talks to the desktop app (native messaging versus a local-only connection). We'll decide that when we reach Phase 7. It is not needed for the MVP.

## 4. Database Schema (SQLite)

```sql
-- The folder(s) the user chose to scan
CREATE TABLE watched_folders (
  id INTEGER PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  last_scanned_at TEXT
);

-- Fixed list of categories
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE      -- Images, Videos, Audio, Documents, ...
);

-- Extension -> category rules
CREATE TABLE extension_rules (
  extension TEXT PRIMARY KEY,    -- lowercase, no dot: 'jpg'
  category_id INTEGER NOT NULL REFERENCES categories(id)
);

-- One row per file found on disk
CREATE TABLE files (
  id INTEGER PRIMARY KEY,
  folder_id INTEGER NOT NULL REFERENCES watched_folders(id),
  path TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  extension TEXT,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  size_bytes INTEGER NOT NULL,
  created_at TEXT,
  modified_at TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  is_missing INTEGER NOT NULL DEFAULT 0,   -- file vanished since last scan
  scanned_at TEXT NOT NULL
);
CREATE INDEX idx_files_category ON files(category_id);
CREATE INDEX idx_files_size ON files(size_bytes);
CREATE INDEX idx_files_modified ON files(modified_at);

-- Only exists when real metadata was captured. No row = Unknown.
CREATE TABLE file_sources (
  file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
  website TEXT,                  -- e.g. 'pinterest.com'
  browser TEXT,                  -- e.g. 'Chrome'
  page_url TEXT,
  referrer_url TEXT,
  download_url TEXT,
  captured_at TEXT NOT NULL
);

-- One row per "Apply" the user confirms
CREATE TABLE operations (
  id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,          -- applied | partially_applied | undone
  undone_at TEXT
);

-- Each individual move inside an operation
CREATE TABLE operation_items (
  id INTEGER PRIMARY KEY,
  operation_id INTEGER NOT NULL REFERENCES operations(id),
  file_id INTEGER REFERENCES files(id),
  from_path TEXT NOT NULL,
  to_path TEXT NOT NULL,         -- final path actually used (after any rename)
  status TEXT NOT NULL,          -- moved | failed | undone
  error TEXT
);

-- Simple app settings (theme, chosen folder, ...)
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

### Why it's shaped this way

- file_sources is separate so "unknown" is the absence of data, not a made-up value.
- Rescans must upsert (update by path), not delete and reinsert, otherwise favorites would be lost.
- operation_items.to_path stores the path actually used, so undo works even when a duplicate name was renamed.
- Storage analytics need no extra tables: they are SUM(size_bytes) grouped by category.

## 5. UI/UX Page Structure

A left sidebar with the pages below, a top bar with search, and a content area.

| Page | Purpose | Main elements |
|------|---------|---------------|
| Dashboard | Overview | Stat cards (files, storage), category storage chart, recent files, largest files, category overview |
| Library | Browse everything | Grid/list toggle, search, sort, category and source filters, file cards |
| Category view | One category | Same as Library, pre-filtered (reached from sidebar or dashboard) |
| Sources | Source collections | Pinterest, Chrome Downloads, Other websites, Unknown, with counts |
| Favorites | Starred files | Library view filtered to favorites |
| Storage | Analytics | Storage per category, percentages, total, largest files |
| Organize | Safe reorganizing | Choose target folders, preview table, Apply, results |
| History | Operation log | Past operations, Undo button where supported |
| Settings | Preferences | Chosen folder, rescan, theme (light/dark/system) |

**Preview panel:** clicking a file opens a side panel with the correct preview (image, video player, audio player, PDF page), plus name, extension, size, date, a favorite star, and "Open".

**Design system** (from your direction): off-white background, lavender and soft purple accents, subtle grey borders, rounded cards, clear typography, light and dark variants defined once as color tokens in Tailwind so switching theme is one class change.

**States to design on purpose:** empty (no folder chosen), scanning (progress), no results, and error.

## 6. Component Hierarchy

```
App
├── ThemeProvider
├── AppShell
│   ├── Sidebar
│   │   └── NavItem (×9)
│   ├── TopBar
│   │   ├── SearchInput
│   │   └── ThemeToggle
│   └── <Page outlet>
│       ├── DashboardPage
│       │   ├── StatCard
│       │   ├── CategoryStorageChart
│       │   ├── RecentFilesList
│       │   ├── LargestFilesList
│       │   └── CategoryOverviewGrid
│       ├── LibraryPage (also Category, Favorites, Sources detail)
│       │   ├── FilterBar (CategoryFilter, SourceFilter, SortMenu, ViewToggle)
│       │   ├── FileGrid / FileList
│       │   │   └── FileCard / FileRow
│       │   │       ├── Thumbnail
│       │   │       └── FavoriteButton
│       │   └── PreviewPanel
│       │       ├── ImagePreview
│       │       ├── VideoPreview
│       │       ├── AudioPreview
│       │       ├── PdfPreview
│       │       └── FileDetails
│       ├── SourcesPage
│       ├── StoragePage
│       ├── OrganizePage
│       │   ├── TargetFolderPicker
│       │   ├── ChangePreviewTable
│       │   └── ApplyBar
│       ├── HistoryPage
│       │   └── OperationRow (with UndoButton)
│       └── SettingsPage
└── Shared UI: Button, Card, Badge, Modal, EmptyState, ProgressBar
```

**State approach** (kept simple for a beginner): data comes from the database through small "hooks" (for example useFiles(filters)). Filter and sort choices live in React state. No heavy state library in the MVP.

## 7. Recommended Folder Structure

```
tidynest/
├── src/                         # React frontend
│   ├── app/                     # App, routes, providers
│   ├── pages/                   # one folder per page
│   ├── components/
│   │   ├── ui/                  # Button, Card, Badge...
│   │   ├── layout/              # Sidebar, TopBar
│   │   ├── files/               # FileCard, FileGrid, PreviewPanel...
│   │   └── charts/
│   ├── data/
│   │   ├── FileRepository.ts    # the interface
│   │   ├── sqliteRepository.ts  # desktop version
│   │   └── sampleRepository.ts  # web demo version
│   ├── hooks/
│   ├── lib/                     # formatBytes, formatDate, categories
│   ├── types/
│   └── styles/                  # Tailwind theme tokens
├── src-tauri/                   # Rust backend
│   ├── src/
│   │   ├── commands/            # scan.rs, move_files.rs, ...
│   │   ├── scanner/             # walking + classification
│   │   ├── safety/              # path checks, safe move, undo
│   │   └── main.rs / lib.rs
│   ├── capabilities/            # permission rules
│   └── tauri.conf.json
├── migrations/                  # numbered .sql files for the schema
├── extension/                   # Chrome extension (later phase)
├── demo/                        # Vercel demo entry + sample data
├── tests/
└── docs/                        # this blueprint, decisions
```

**Why data/FileRepository:** the UI only talks to this interface. That single seam lets the Vercel demo run on fake data with the same UI, so there is no risk of the web version touching real files.

## 8. Security Considerations

Security is the most important design area, because the app reads and moves personal files.

1. **Least permissions.** Tauri denies file access by default. Grant only what's needed: reading the user-chosen folder, moving files within user-chosen folders, opening files. Declare these in capabilities/.
2. **Scope to chosen folders.** The asset protocol (used for previews) and file access are limited to the Downloads folder and the user-chosen destination folders, never the whole disk.
3. **No network by default.** The desktop app makes no network requests in the MVP. Add a strict Content Security Policy so the webview can't load remote scripts. Nothing is uploaded, ever.
4. **Validate every path in Rust.** The frontend is never trusted. Before any move, Rust checks the source is inside a watched folder, the destination is inside an allowed folder, and the path has no tricks like ..
5. **Never overwrite, never delete.** The move command refuses if the target exists and instead picks a free name (photo (1).jpg). There is no delete command in the app at all, so it cannot happen by accident.
6. **Make moves recoverable.** Log each move in operation_items before and update it after. If the app crashes mid-operation, history still shows what happened.
7. **Handle symlinks carefully.** The scanner skips symbolic links so it can't be tricked into leaving the chosen folder.
8. **Demo isolation.** The Vercel build contains only sample data and no file-access code, so a personal file cannot reach it.
9. **Future extension.** Request minimal browser permissions, send data only to the local app, and store no browsing history beyond the fields you listed.
10. **Dependencies.** Keep them few, pin versions, and run npm audit and cargo audit occasionally.

## 9. Development Roadmap

Each phase ends with something you can run and show. We build one phase at a time.

| Phase | Goal | Result you can see |
|-------|------|-------------------|
| 0. Setup | Install Rust and Node, create Tauri 2 + React + TS + Tailwind + Vite project, GitHub repo | Empty app window opens |
| 1. Design shell | Theme tokens, light/dark mode, sidebar, page placeholders, sample data | Beautiful navigation shell |
| 2. Scanner | Rust folder scan, categorization, skip incomplete downloads, SQLite schema | Real files appear in a basic list |
| 3. Dashboard and Library | Stats, category storage, recent, largest; search, sort, filter | MVP complete. Usable dashboard and browser |
| 4. Previews | Image thumbnails, audio, video, PDF, preview panel, open in default app, favorites | Rich visual library |
| 5. Storage and Sources | Analytics page, source collections with "Unknown" handling | Full analytics |
| 6. Safe organizing | Organize preview, safe move, duplicate names, history, undo | Safe reorganizing |
| 7. Demo and extension | Vercel sample-data demo; Chrome extension for future downloads | Public demo and optional capture |

**Practical advice:** Phases 0 to 3 are the MVP. Don't start Phase 4 until Phase 3 works on your real Downloads folder. That discipline is what keeps the project finishable.

## 10. Testing Strategy

| Layer | What to test | Tool |
|-------|--------------|------|
| Rust unit tests | Categorization by extension, incomplete-file skipping, duplicate-name generation, path validation | cargo test |
| Rust integration tests | Scan and move inside a temporary test folder, then check undo restores everything | cargo test with temp dirs |
| Frontend unit tests | formatBytes, filtering, sorting, storage percentage math | Vitest |
| Component tests | FileCard, FilterBar, PreviewPanel states | Vitest + React Testing Library |
| End-to-end | Scan, filter, favorite, preview, organize, undo | Playwright (web demo first; desktop later if worthwhile) |
| Manual safety checklist | Run before each release (below) | You |

### Safety checklist (manual, every release)

- Move a file onto an existing name: nothing is overwritten.
- Undo a move: the file returns, and a renamed duplicate also returns correctly.
- Start with a .crdownload file: it is skipped.
- Run on a folder with 5,000+ files: UI stays responsive.
- Confirm no network traffic from the desktop app.
- Confirm no code path deletes a file.

**Golden rule:** never test moving code on your real Downloads folder. Use a throwaway test folder full of dummy files.

## Open Decisions Summary

1. Which operating system are you developing on? Setup steps and some source-metadata options differ.
2. Which file extensions do your DaVinci Resolve assets use?
3. Chrome extension to desktop app communication method (decide in Phase 7).
