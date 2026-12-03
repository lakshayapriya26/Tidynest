import { formatBytes, formatDate } from '../../lib/utils'
import type { FileRecord, Category } from '../../types'

interface FileListProps {
  files: FileRecord[]
  categories: Category[]
  isFavorite: (fileId: number) => boolean
  onToggleFavorite: (fileId: number) => void
  onOpenPreview: (file: FileRecord) => void
}

export function FileList({ files, categories, isFavorite, onToggleFavorite, onOpenPreview }: FileListProps) {
  return (
    <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-700 bg-slate-850">
            <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
              Name
            </th>
            <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
              Category
            </th>
            <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
              Size
            </th>
            <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
              Modified
            </th>
            <th className="text-center py-3 px-4 text-sm font-medium text-gray-400">
              Favorite
            </th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => {
            const category = categories.find(c => c.id === file.category_id)
            return (
              <tr
                key={file.id}
                className="border-b border-slate-700 hover:bg-slate-850 transition-colors cursor-pointer"
                onClick={() => onOpenPreview(file)}
              >
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">📄</span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-300 truncate" title={file.name}>
                        {file.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {file.extension || 'unknown'}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <span className="text-sm text-gray-400">
                    {category?.name || 'Unknown'}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <span className="text-sm text-gray-400">
                    {formatBytes(file.size_bytes)}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <span className="text-sm text-gray-400">
                    {formatDate(file.modified_at)}
                  </span>
                </td>
                <td className="py-3 px-4 text-center">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleFavorite(file.id)
                    }}
                    className="text-lg hover:scale-110 transition-transform"
                  >
                    {isFavorite(file.id) ? '⭐' : '☆'}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {files.length === 0 && (
        <div className="py-12 text-center">
          <p className="text-gray-400">No files found</p>
        </div>
      )}
    </div>
  )
}
