import { useState } from 'react'

interface SidebarProps {
  currentPage: string
  onPageChange: (page: string) => void
}

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'library', label: 'All Files', icon: '▰' },
  { id: 'category-1', label: 'Images', icon: '▧' },
  { id: 'category-2', label: 'Videos', icon: '▶' },
  { id: 'sources', label: 'Sources', icon: '◎' },
  { id: 'favorites', label: 'Favorites', icon: '☆' },
  { id: 'storage', label: 'Storage', icon: '▤' },
  { id: 'organize', label: 'Organize', icon: '▣' },
  { id: 'history', label: 'History', icon: '◷' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
]

export function Sidebar({ currentPage, onPageChange }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside
      className={`bg-slate-850 border-r border-slate-700 transition-all duration-300 ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      <div className="flex flex-col h-full">
        {/* Logo */}
        <div className="p-4 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-lavender-400 rounded-lg flex items-center justify-center text-white font-bold">
              T
            </div>
            {!collapsed && (
              <span className="font-bold text-lg text-gray-50">
                TidyNest
              </span>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 overflow-y-auto">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => onPageChange(item.id)}
                  aria-current={currentPage === item.id ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 border-l-4 px-3 py-2 rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] ${
                    currentPage === item.id
                      ? 'border-[#F59E0B] bg-[#FDE68A] text-[#422006]'
                      : 'border-transparent text-[#CBD5E1] hover:bg-[#FDE68A]/10 hover:text-[#FDE68A]'
                  }`}
                  title={collapsed ? item.label : undefined}
                >
                  <span aria-hidden="true" className="w-6 text-center text-xl text-current">{item.icon}</span>
                  {!collapsed && <span className="font-medium">{item.label}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* Collapse Toggle */}
        <div className="p-3 border-t border-slate-700">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-gray-400 hover:bg-slate-875 hover:text-gray-300 rounded-lg transition-colors"
          >
            <span>{collapsed ? '→' : '←'}</span>
            {!collapsed && <span className="text-sm">Collapse</span>}
          </button>
        </div>
      </div>
    </aside>
  )
}
