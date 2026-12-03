import type { Category, SortField, SortDirection } from '../../types'

interface FilterBarProps {
  categories: Category[]
  searchQuery: string
  onSearchChange: (query: string) => void
  selectedCategory: number | undefined
  onCategoryChange: (categoryId: number | undefined) => void
  sortField: SortField
  onSortFieldChange: (field: SortField) => void
  sortDirection: SortDirection
  onSortDirectionChange: (direction: SortDirection) => void
  viewMode: 'grid' | 'list'
  onViewModeChange: (mode: 'grid' | 'list') => void
}

export function FilterBar({
  categories,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  sortField,
  onSortFieldChange,
  sortDirection,
  onSortDirectionChange,
  viewMode,
  onViewModeChange,
}: FilterBarProps) {
  return (
    <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-4 mb-6">
      <div className="flex flex-wrap gap-4 items-center">
        {/* Search */}
        <div className="flex-1 min-w-[200px]">
          <input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full px-4 py-2 border border-slate-600 rounded-lg bg-slate-900 text-gray-300 focus:outline-none focus:ring-2 focus:ring-lavender-400"
          />
        </div>

        {/* Category Filter */}
        <select
          value={selectedCategory || ''}
          onChange={(e) => onCategoryChange(e.target.value ? Number(e.target.value) : undefined)}
          className="px-4 py-2 border border-slate-600 rounded-lg bg-slate-900 text-gray-300 focus:outline-none focus:ring-2 focus:ring-lavender-400"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        {/* Sort */}
        <select
          value={sortField}
          onChange={(e) => onSortFieldChange(e.target.value as SortField)}
          className="px-4 py-2 border border-slate-600 rounded-lg bg-slate-900 text-gray-300 focus:outline-none focus:ring-2 focus:ring-lavender-400"
        >
          <option value="name">Sort by Name</option>
          <option value="size_bytes">Sort by Size</option>
          <option value="modified_at">Sort by Modified</option>
          <option value="created_at">Sort by Created</option>
        </select>

        {/* Sort Direction */}
        <button
          onClick={() => onSortDirectionChange(sortDirection === 'asc' ? 'desc' : 'asc')}
          className="px-4 py-2 border border-slate-600 rounded-lg bg-slate-900 text-gray-300 hover:bg-slate-850 transition-colors"
        >
          {sortDirection === 'asc' ? '↑ Asc' : '↓ Desc'}
        </button>

        {/* View Toggle */}
        <div className="flex border border-slate-600 rounded-lg overflow-hidden">
          <button
            onClick={() => onViewModeChange('grid')}
            className={`px-4 py-2 transition-colors ${
              viewMode === 'grid'
                ? 'bg-lavender-400 text-white'
                : 'bg-slate-900 text-gray-300 hover:bg-slate-850'
            }`}
          >
            Grid
          </button>
          <button
            onClick={() => onViewModeChange('list')}
            className={`px-4 py-2 transition-colors ${
              viewMode === 'list'
                ? 'bg-lavender-400 text-white'
                : 'bg-slate-900 text-gray-300 hover:bg-slate-850'
            }`}
          >
            List
          </button>
        </div>
      </div>
    </div>
  )
}
