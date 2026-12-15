import type { FileRecord } from '../types'

/**
 * Smart asset organization labels.
 *
 * These mirror the heuristics in src-tauri/src/categorization/mod.rs. The
 * scanner stores its best guess in files.smart_category; users can override it
 * manually (files.smart_category_manual = 1) and rescans will not overwrite it.
 * A null smart_category means the file lands directly in its parent folder.
 */
export const SMART_CATEGORY_OPTIONS: Record<string, string[]> = {
  Images: [
    'Pinterest',
    'Stock Images',
    'Screenshots',
    'Wallpapers',
    'Icons and UI Assets',
    'Textures and Backgrounds',
    'AI Generated',
    'Unknown Source',
  ],
  Videos: [
    'Pinterest Videos',
    'Stock Footage',
    'Screen Recordings',
    'Editing Clips',
    'Exports',
    'Unknown Source',
  ],
  Audio: [
    'Sound Effects',
    'Music',
    'Voiceovers',
    'Ambience',
  ],
  Documents: [
    'PDFs',
    'Word Documents',
    'Spreadsheets',
    'Presentations',
  ],
  'Editing Assets': [
    'LUTs',
    'Fusion Fuses',
    'Transitions and Presets',
    'Fusion Macros',
    'Titles and Templates',
    'Effects and Plugins',
  ],
  Other: [
    'Fonts',
    'Archives',
    'Installers',
    'Unknown Files',
  ],
}

/**
 * Canonical parent folder for each coarse category. Archives, Installers and
 * Other all organize under a single "Other" parent per the product spec.
 */
const CANONICAL_PARENT: Record<string, string> = {
  Images: 'Images',
  Videos: 'Videos',
  Audio: 'Audio',
  Documents: 'Documents',
  'Editing Assets': 'DaVinci Resolve Assets',
  Archives: 'Other',
  Installers: 'Other',
  Other: 'Other',
}

// Legacy display name used before the category was renamed.
const LEGACY_CATEGORY_NAMES: Record<string, string> = {
  'Editing Assets and Plugins': 'Editing Assets',
}

/** Manual-classification options for a file's coarse category, or []. */
export function smartCategoryOptionsFor(categoryName: string | undefined): string[] {
  return categoryName ? SMART_CATEGORY_OPTIONS[categoryName] ?? [] : []
}

/**
 * Parent folder for a file. User overrides in settings.categoryFolderNames win
 * unless they merely repeat the legacy default (which would shadow the
 * canonical parent, e.g. "Editing Assets" vs "DaVinci Resolve Assets").
 */
export function resolveParentFolder(
  categoryId: number,
  categoryName: string,
  overrides: Record<number, string>,
): string {
  const canonical = CANONICAL_PARENT[categoryName] ?? categoryName
  const legacyDefault = LEGACY_CATEGORY_NAMES[categoryName] ?? categoryName
  const override = overrides[categoryId]
  return override && override !== legacyDefault ? override : canonical
}

function splitName(name: string) {
  const dot = name.lastIndexOf('.')
  return dot > 0
    ? { stem: name.slice(0, dot), extension: name.slice(dot) }
    : { stem: name, extension: '' }
}

function comparablePath(path: string) {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLocaleLowerCase()
}

/**
 * Build the requested destination for a file:
 *   <root>/<parent>/<smartLabel>/<filename>   (smartLabel present)
 *   <root>/<parent>/<filename>                (smart_category is null)
 */
export function buildDestinationPath(
  root: string,
  parentFolder: string,
  smartLabel: string | null,
  fileName: string,
): string {
  const separator = root.includes('\\') ? '\\' : '/'
  const cleanRoot = root.replace(/[\\/]+$/, '')
  const segments = [cleanRoot, parentFolder]
  if (smartLabel) segments.push(smartLabel)
  segments.push(fileName)
  return segments.join(separator)
}

/** Pick a non-conflicting sibling name for planned destinations. */
export function uniqueVirtualPath(
  requested: string,
  fileId: number,
  files: FileRecord[],
  planned: { file_id: number; destination_path: string }[],
): string {
  let destination = requested
  const separator = requested.includes('\\') ? '\\' : '/'
  const { stem, extension } = splitName(requested.split(/[\\/]/).pop() || '')
  const lastSeparator = Math.max(requested.lastIndexOf('/'), requested.lastIndexOf('\\'))
  const directory = lastSeparator >= 0 ? requested.slice(0, lastSeparator) : ''
  let suffix = 2
  while (
    files.some(file => file.id !== fileId && comparablePath(file.path) === comparablePath(destination)) ||
    planned.some(move => move.file_id !== fileId && comparablePath(move.destination_path) === comparablePath(destination))
  ) {
    destination = `${directory ? `${directory}${separator}` : ''}${stem} (${suffix++})${extension}`
  }
  return destination
}

export function isVirtualPathOccupied(
  requested: string,
  fileId: number,
  files: FileRecord[],
  planned: { file_id: number; destination_path: string }[],
): boolean {
  return files.some(file => file.id !== fileId && comparablePath(file.path) === comparablePath(requested)) ||
    planned.some(move => move.file_id !== fileId && comparablePath(move.destination_path) === comparablePath(requested))
}
