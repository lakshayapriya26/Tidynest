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

const STORAGE_KEY = 'tidynest.app.settings'

export function loadAppSettings(): AppSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_APP_SETTINGS }
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { ...DEFAULT_APP_SETTINGS }
    const parsed: Partial<AppSettings> | null = JSON.parse(saved)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_APP_SETTINGS }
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
      ...DEFAULT_APP_SETTINGS,
      ...parsed,
      theme: parsed.theme === 'light' || parsed.theme === 'system' ? parsed.theme : 'dark',
      defaultDestination: typeof parsed.defaultDestination === 'string'
        ? parsed.defaultDestination
        : DEFAULT_APP_SETTINGS.defaultDestination,
      duplicateHandling: parsed.duplicateHandling === 'skip' ? 'skip' : 'rename',
      confirmBeforeMove: typeof parsed.confirmBeforeMove === 'boolean'
        ? parsed.confirmBeforeMove
        : DEFAULT_APP_SETTINGS.confirmBeforeMove,
      defaultWatchedFolderId: typeof parsed.defaultWatchedFolderId === 'number' || parsed.defaultWatchedFolderId === null
        ? parsed.defaultWatchedFolderId
        : DEFAULT_APP_SETTINGS.defaultWatchedFolderId,
      categoryFolderNames: {
        ...DEFAULT_APP_SETTINGS.categoryFolderNames,
        ...categoryFolderNames,
      },
    }
  } catch {
    return { ...DEFAULT_APP_SETTINGS }
  }
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }
}
