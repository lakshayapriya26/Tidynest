# TidyNest Privacy Statement

**Effective date:** v0.1.0 (first public release)

TidyNest is designed to be local-first. This document describes what the application accesses, stores, and transmits, based on the actual implementation.

## Data that stays on your device

- **File metadata** — paths, names, extensions, sizes, and timestamps of files inside folders you explicitly select are stored in a local SQLite database (`tidynest.db`) in the app's data directory.
- **Library state** — favorites, smart-category overrides, watched folders, and settings are stored in the same local database.
- **Operation history** — records of organize/undo operations (paths and statuses) are stored locally so you can undo moves and recover interrupted operations.

## What the app accesses

- The app reads directory listings and file metadata **only inside folders you select** through the native folder picker (or folders you have previously authorized).
- File previews read the selected file's contents locally to display images, video, audio, or PDFs. File contents are never uploaded or transmitted.
- Organize **moves** files between folders you have selected. It never deletes files and never overwrites existing files without a safe rename.

## Network and telemetry

- **TidyNest makes no network requests.** There is no analytics, telemetry, crash reporting, or account system.
- The browser demo stores preferences in your browser's `localStorage` only; it contains no real file data.

## What is never collected

- No file contents leave your device.
- No personal information is collected or transmitted.
- No data is shared with third parties.

## Your controls

- Remove a folder from the watched list at any time (Settings); this only stops tracking it — no files are deleted.
- Delete the app's local database to remove all stored metadata.
- Uninstalling the app removes the application; the local database is removed with app data.

## Browser demo

The web demo uses virtual sample records only. It cannot access your files, and its settings are stored in your browser's local storage.
