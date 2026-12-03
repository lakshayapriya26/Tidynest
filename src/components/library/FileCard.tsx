import { formatBytes, formatDate } from '../../lib/utils'
import type { FileRecord, Category } from '../../types'

interface FileCardProps {
  file: FileRecord
  category: Category
  isFavorite: boolean
  onToggleFavorite: (fileId: number) => void
  onOpenPreview: (file: FileRecord) => void
}

export function FileCard({ file, category, isFavorite, onToggleFavorite, onOpenPreview }: FileCardProps) {
  return (
    <div 
      className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-4 hover:shadow-md transition-shadow cursor-pointer"
      onClick={() => onOpenPreview(file)}
    >
      {/* File Icon/Preview Placeholder */}
      <div className="aspect-square bg-gradient-to-br from-lavender-400/10 to-slate-850 rounded-lg mb-3 flex items-center justify-center">
        <span className="text-4xl">📄</span>
      </div>

      {/* File Name */}
      <h4 className="font-medium text-gray-300 text-sm truncate mb-1" title={file.name}>
        {file.name}
      </h4>

      {/* File Info */}
      <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
        <span>{formatBytes(file.size_bytes)}</span>
        <span className="px-2 py-0.5 bg-lavender-400/20 text-lavender-400 rounded-full">
          {category.name}
        </span>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-700">
        <span className="text-xs text-gray-500">
          {formatDate(file.modified_at)}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onToggleFavorite(file.id)
          }}
          className="text-lg hover:scale-110 transition-transform"
        >
          {isFavorite ? '⭐' : '☆'}
        </button>
      </div>
    </div>
  )
}
