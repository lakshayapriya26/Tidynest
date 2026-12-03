export type ThemePreference = 'dark' | 'light' | 'system'
export type DuplicateHandling = 'rename' | 'skip'

export interface AppSettings {
  theme: ThemePreference
  defaultDestination: string
  categoryFolderNames: Record<number, string>
  duplicateHandling: DuplicateHandling
  confirmBeforeMove: boolean
  defaultWatchedFolderId: number | null
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultDestination: '/TidyNest Organized',
  categoryFolderNames: {
    1: 'Images',
    2: 'Videos',
    3: 'Audio',
    4: 'Documents',
    5: 'Archives',
    6: 'Editing Assets',
    7: 'Installers',
    8: 'Other',
  },
  duplicateHandling: 'rename',
  confirmBeforeMove: true,
  defaultWatchedFolderId: 1,
}

export const DEFAULT_DESKTOP_APP_SETTINGS: AppSettings = {
  ...DEFAULT_APP_SETTINGS,
  defaultDestination: '',
  defaultWatchedFolderId: null,
  categoryFolderNames: { ...DEFAULT_APP_SETTINGS.categoryFolderNames },
}

const STORAGE_KEY = 'tidynest.app.settings'

export function parseAppSettings(
  serialized: string | null,
  fallback: AppSettings = DEFAULT_APP_SETTINGS,
): AppSettings {
  if (!serialized) return { ...fallback, categoryFolderNames: { ...fallback.categoryFolderNames } }
  try {
    const parsed: Partial<AppSettings> | null = JSON.parse(serialized)
    if (!parsed || typeof parsed !== 'object') return { ...fallback }
    const savedCategoryFolderNames = parsed.categoryFolderNames &&
      typeof parsed.categoryFolderNames === 'object' &&
      !Array.isArray(parsed.categoryFolderNames)
      ? parsed.categoryFolderNames
      : {}
    const categoryFolderNames = Object.fromEntries(
      Object.entries(savedCategoryFolderNames)
        .filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    )
    return {
      ...fallback,
      ...parsed,
      theme: parsed.theme === 'light' || parsed.theme === 'system' ? parsed.theme : 'dark',
      defaultDestination: typeof parsed.defaultDestination === 'string'
        ? parsed.defaultDestination
        : fallback.defaultDestination,
      duplicateHandling: parsed.duplicateHandling === 'skip' ? 'skip' : 'rename',
      confirmBeforeMove: typeof parsed.confirmBeforeMove === 'boolean'
        ? parsed.confirmBeforeMove
        : fallback.confirmBeforeMove,
      defaultWatchedFolderId: typeof parsed.defaultWatchedFolderId === 'number' || parsed.defaultWatchedFolderId === null
        ? parsed.defaultWatchedFolderId
        : fallback.defaultWatchedFolderId,
      categoryFolderNames: {
        ...fallback.categoryFolderNames,
        ...categoryFolderNames,
      },
    }
  } catch {
    return { ...fallback, categoryFolderNames: { ...fallback.categoryFolderNames } }
  }
}

export function loadAppSettings(): AppSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_APP_SETTINGS }
  return parseAppSettings(localStorage.getItem(STORAGE_KEY))
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }
}
