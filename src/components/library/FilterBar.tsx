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
    <div className="mb-6 rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="min-w-0 flex-1 basis-full sm:basis-auto sm:min-w-[200px]">
          <input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-xl border border-line bg-page px-4 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-sage"
          />
        </div>

        {/* Category Filter */}
        <select
          value={selectedCategory || ''}
          onChange={(e) => onCategoryChange(e.target.value ? Number(e.target.value) : undefined)}
          className="max-w-full rounded-xl border border-line bg-page px-4 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-sage"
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
          className="max-w-full rounded-xl border border-line bg-page px-4 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-sage"
        >
          <option value="name">Sort by Name</option>
          <option value="size_bytes">Sort by Size</option>
          <option value="modified_at">Sort by Modified</option>
          <option value="created_at">Sort by Created</option>
        </select>

        {/* Sort Direction */}
        <button
          onClick={() => onSortDirectionChange(sortDirection === 'asc' ? 'desc' : 'asc')}
          className="max-w-full rounded-xl border border-line bg-page px-4 py-2 text-sm text-ink transition-colors hover:bg-sage-light/50"
        >
          {sortDirection === 'asc' ? '↑ Asc' : '↓ Desc'}
        </button>

        {/* View Toggle */}
        <div className="flex max-w-full overflow-hidden rounded-xl border border-line bg-page">
          <button
            onClick={() => onViewModeChange('grid')}
            className={`px-4 py-2 text-sm transition-colors ${
              viewMode === 'grid'
                ? 'bg-sage-light font-semibold text-ink'
                : 'text-muted hover:bg-sage-light/40'
            }`}
          >
            Grid
          </button>
          <button
            onClick={() => onViewModeChange('list')}
            className={`px-4 py-2 text-sm transition-colors ${
              viewMode === 'list'
                ? 'bg-sage-light font-semibold text-ink'
                : 'text-muted hover:bg-sage-light/40'
            }`}
          >
            List
          </button>
        </div>
      </div>
    </div>
  )
}
