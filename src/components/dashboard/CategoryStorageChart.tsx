import { formatBytes } from '../../lib/utils'
import type { CategoryStorage } from '../../types'

interface CategoryStorageChartProps {
  categoryStorage: CategoryStorage[]
}

const barColors = ['bg-sage', 'bg-blush', 'bg-taupe', 'bg-beige', 'bg-sage-deep']

export function CategoryStorageChart({ categoryStorage }: CategoryStorageChartProps) {
  const totalSize = categoryStorage.reduce((sum, cat) => sum + cat.size_bytes, 0)

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <h3 className="mb-4 text-lg font-semibold text-ink">
        Storage by Category
      </h3>

      {categoryStorage.length === 0 ? (
        <p className="text-sm text-muted">No storage data available</p>
      ) : (
        <div className="space-y-3">
          {categoryStorage.map((category, index) => {
            const percentage = totalSize > 0 ? (category.size_bytes / totalSize) * 100 : 0
            return (
              <div key={category.category_id}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">
                    {category.category_name}
                  </span>
                  <span className="text-muted">
                    {formatBytes(category.size_bytes)} ({percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-sage-light/50">
                  <div
                    className={`${barColors[index % barColors.length]} h-2 rounded-full transition-all`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted">
                  {category.file_count} files
                </p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
