import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { AppShell } from './components/layout/AppShell'
import { Dashboard } from './pages/Dashboard'
import { Library } from './pages/Library'
import { Storage } from './pages/Storage'
import { Sources } from './pages/Sources'
import { Favorites } from './pages/Favorites'
import { Organize } from './pages/Organize'
import { History } from './pages/History'
import { Settings } from './pages/Settings'
import {
  DEFAULT_DESKTOP_APP_SETTINGS,
  loadAppSettings,
  parseStoredAppSettings,
  saveAppSettings,
  type AppSettings,
} from './lib/appSettings'
import { fileRepository, isDesktopEnvironment } from './data/repository'

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard')
  const [settings, setSettings] = useState<AppSettings>(() =>
    isDesktopEnvironment ? DEFAULT_DESKTOP_APP_SETTINGS : loadAppSettings(),
  )
  const [settingsReady, setSettingsReady] = useState(!isDesktopEnvironment)
  const [startupError, setStartupError] = useState('')
  const [inaccessibleFolders, setInaccessibleFolders] = useState<string[]>([])

  useEffect(() => {
    if (!isDesktopEnvironment || !fileRepository.getSetting) return
    let active = true
    void fileRepository.getSetting('appSettings')
      .then(saved => {
        if (active) {
          setSettings(parseStoredAppSettings(saved, DEFAULT_DESKTOP_APP_SETTINGS))
        }
      })
      .catch(error => {
        if (active) setStartupError(`Could not load desktop settings: ${String(error)}`)
      })
      .finally(() => {
        if (active) setSettingsReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!settingsReady || startupError) return
    if (!isDesktopEnvironment) {
      saveAppSettings(settings)
      return
    }
    if (!fileRepository.setSetting) return
    void fileRepository.setSetting('appSettings', JSON.stringify(settings))
      .catch(error => setStartupError(`Could not save desktop settings: ${String(error)}`))
  }, [settings, settingsReady, startupError])

  useEffect(() => {
    if (!isDesktopEnvironment || !settingsReady || startupError) return
    if (!fileRepository.restoreSelectedFolders) return
    void fileRepository.restoreSelectedFolders(
      settings.defaultWatchedFolderId,
      settings.defaultDestination,
    ).then(results => {
      const failed = results.filter(result => !result.accessible)
      if (failed.length > 0) {
        setInaccessibleFolders(failed.map(result => result.path))
      }
    }).catch(error => {
      setStartupError(`Could not restore the selected folders: ${String(error)}`)
    })
  }, [
    settings.defaultWatchedFolderId,
    settings.defaultDestination,
    settingsReady,
    startupError,
  ])

  useEffect(() => {
    const root = document.documentElement
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () => {
      const theme = settings.theme === 'system'
        ? (mediaQuery.matches ? 'dark' : 'light')
        : settings.theme
      root.dataset.theme = theme
      root.style.colorScheme = theme
    }

    applyTheme()
    if (settings.theme !== 'system') return
    mediaQuery.addEventListener('change', applyTheme)
    return () => mediaQuery.removeEventListener('change', applyTheme)
  }, [settings.theme])

  const handleSettingsChange = (nextSettings: AppSettings) => {
    setSettings(nextSettings)
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard />
      case 'library':
        return <Library />
      case 'category-1':
        return <Library categoryId={1} />
      case 'category-2':
        return <Library categoryId={2} />
      case 'sources':
        return <Sources />
      case 'favorites':
        return <Favorites />
      case 'storage':
        return <Storage />
      case 'organize':
        return <Organize settings={settings} onSettingsChange={handleSettingsChange} />
      case 'history':
        return <History />
      case 'settings':
        return <Settings settings={settings} onSettingsChange={handleSettingsChange} />
      default:
        return <Dashboard />
    }
  }

  return (
    <AppShell currentPage={currentPage} onPageChange={setCurrentPage}>
      {isDesktopEnvironment && !settingsReady ? (
        <p className="text-muted">Opening the local TidyNest database...</p>
      ) : (
        <>
          {startupError && (
            <div role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger-bg p-3 text-danger">
              {startupError}
            </div>
          )}
          {inaccessibleFolders.length > 0 && (
            <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-warn/50 bg-warn-bg p-3 text-sm text-warn">
              <div>
                <p className="font-medium">
                  {inaccessibleFolders.length} folder(s) could not be accessed. Their files remain in the library, but previews and organization are unavailable until the folder is reachable again:
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {inaccessibleFolders.slice(0, 5).map(path => (
                    <li key={path} className="break-all">{path}</li>
                  ))}
                  {inaccessibleFolders.length > 5 && <li>…and {inaccessibleFolders.length - 5} more</li>}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => setInaccessibleFolders([])}
                className="shrink-0 rounded px-2 py-1 text-warn hover:bg-warn-bg"
                aria-label="Dismiss folder warning"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          )}
          {renderPage()}
        </>
      )}
    </AppShell>
  )
}

export default App
