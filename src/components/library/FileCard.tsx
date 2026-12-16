import { formatBytes, formatDate } from '../../lib/utils'
import { FileTypeIcon } from '../ui/FileTypeIcon'
import { FavoriteButton } from '../ui/FavoriteButton'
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
      className="min-w-0 cursor-pointer rounded-2xl border border-line bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift"
      onClick={() => onOpenPreview(file)}
    >
      {/* Type preview tile */}
      <div className="mb-3 flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br from-sage-light/60 to-blush/50">
        <FileTypeIcon extension={file.extension} size="lg" />
      </div>

      {/* File Name */}
      <h4 className="mb-1 truncate text-sm font-medium text-ink" title={file.name}>
        {file.name}
      </h4>

      {/* File Info */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted">
        <span className="shrink-0">{formatBytes(file.size_bytes)}</span>
        <span className="min-w-0 truncate rounded-full bg-sage-light px-2 py-0.5 text-sage-deep">
          {category.name}
        </span>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-line pt-2">
        <span className="text-xs text-muted">
          {formatDate(file.modified_at)}
        </span>
        <FavoriteButton
          isFavorite={isFavorite}
          onToggle={() => onToggleFavorite(file.id)}
        />
      </div>
    </div>
  )
}
