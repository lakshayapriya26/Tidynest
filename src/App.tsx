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
import { loadAppSettings, saveAppSettings, type AppSettings } from './lib/appSettings'

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard')
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings())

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
    saveAppSettings(nextSettings)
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
      {renderPage()}
    </AppShell>
  )
}

export default App
