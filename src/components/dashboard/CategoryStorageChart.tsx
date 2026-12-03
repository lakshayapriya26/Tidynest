import { formatBytes } from '../../lib/utils'
import type { CategoryStorage } from '../../types'

interface CategoryStorageChartProps {
  categoryStorage: CategoryStorage[]
}

export function CategoryStorageChart({ categoryStorage }: CategoryStorageChartProps) {
  const totalSize = categoryStorage.reduce((sum, cat) => sum + cat.size_bytes, 0)

  return (
    <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
      <h3 className="text-lg font-semibold text-gray-50 mb-4">
        Storage by Category
      </h3>
      
      {categoryStorage.length === 0 ? (
        <p className="text-gray-400 text-sm">No storage data available</p>
      ) : (
        <div className="space-y-3">
          {categoryStorage.map((category) => {
            const percentage = totalSize > 0 ? (category.size_bytes / totalSize) * 100 : 0
            return (
              <div key={category.category_id}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-gray-300 font-medium">
                    {category.category_name}
                  </span>
                  <span className="text-gray-400">
                    {formatBytes(category.size_bytes)} ({percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-slate-700 rounded-full h-2">
                  <div
                    className="bg-lavender-400 h-2 rounded-full transition-all"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">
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
