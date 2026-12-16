import { useState } from 'react'
import {
  Database,
  Folder,
  FolderOpen,
  History,
  Image,
  LayoutDashboard,
  Link2,
  Settings,
  Star,
  Video,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from 'lucide-react'
import { BeeMascot } from './BeeMascot'

interface SidebarProps {
  currentPage: string
  onPageChange: (page: string) => void
}

const navItems: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'library', label: 'All Files', icon: Folder },
  { id: 'category-1', label: 'Images', icon: Image },
  { id: 'category-2', label: 'Videos', icon: Video },
  { id: 'sources', label: 'Sources', icon: Link2 },
  { id: 'favorites', label: 'Favorites', icon: Star },
  { id: 'storage', label: 'Storage', icon: Database },
  { id: 'organize', label: 'Organize', icon: FolderOpen },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export function Sidebar({ currentPage, onPageChange }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-line bg-surface transition-all duration-300 ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Logo */}
      <div className="flex items-center justify-between gap-2 border-b border-line p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sage text-lg font-bold text-ink">
            T
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <span className="block text-lg font-bold text-ink">TidyNest</span>
              <span className="block text-[11px] text-muted">Your files. Their happy place.</span>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-sage-light/60 hover:text-ink"
        >
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
        </button>
      </div>

      {/* Navigation — scrolls independently */}
      <nav className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const active = currentPage === item.id
            const Icon = item.icon
            return (
              <li key={item.id}>
                <button
                  onClick={() => onPageChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-deep ${
                    active
                      ? 'bg-sage-light font-semibold text-ink'
                      : 'font-medium text-muted hover:bg-sage-light/50 hover:text-ink'
                  }`}
                >
                  <Icon
                    size={20}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className={`shrink-0 ${active ? 'text-sage-deep' : 'text-taupe'}`}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Bee companion — anchored at the bottom */}
      <div className="shrink-0 border-t border-line px-3 pb-4 pt-3">
        <div className="flex flex-col items-center text-center">
          <BeeMascot size={collapsed ? 44 : 84} />
          {!collapsed && (
            <>
              <p className="mt-1 text-sm font-semibold text-ink">Stay consistent!</p>
              <p className="text-xs text-muted">Small steps, big progress ♡</p>
            </>
          )}
        </div>
      </div>
    </aside>
  )
}
