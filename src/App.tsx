import { useEffect, useState } from 'react'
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
    ).catch(error => {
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
        <p className="text-gray-300">Opening the local TidyNest database...</p>
      ) : (
        <>
          {startupError && (
            <div role="alert" className="mb-4 rounded-lg border border-red-800 bg-red-950 p-3 text-red-300">
              {startupError}
            </div>
          )}
          {renderPage()}
        </>
      )}
    </AppShell>
  )
}

export default App
