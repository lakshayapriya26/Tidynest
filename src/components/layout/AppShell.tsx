import { isTauri } from '@tauri-apps/api/core'
import { Sidebar } from './Sidebar'

const isTauriEnvironment = isTauri()

interface AppShellProps {
  children: React.ReactNode
  currentPage: string
  onPageChange: (page: string) => void
}

export function AppShell({ children, currentPage, onPageChange }: AppShellProps) {
  const pageTitle = currentPage === 'library'
    ? 'All Files'
    : currentPage === 'category-1'
      ? 'Images'
      : currentPage === 'category-2'
        ? 'Videos'
        : currentPage.charAt(0).toUpperCase() + currentPage.slice(1)

  return (
    <div className="min-h-screen bg-page">
      <div className="flex h-screen">
        {/* Sidebar */}
        <Sidebar currentPage={currentPage} onPageChange={onPageChange} />

        {/* Main Content */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Top Bar */}
          <header className="border-b border-line bg-surface/80 px-6 py-4 backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-ink">
                  {pageTitle}
                </h1>
                {!isTauriEnvironment && (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-medium text-warn">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-warn"></span>
                      DEMO MODE — real files are not moved
                    </span>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 overflow-y-auto p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}
