import { formatBytes, formatDate } from '../../lib/utils'
import { FileTypeIcon } from '../ui/FileTypeIcon'
import { FavoriteButton } from '../ui/FavoriteButton'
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
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
      <table className="w-full">
        <thead>
          <tr className="border-b border-line bg-page">
            <th className="px-4 py-3 text-left text-sm font-medium text-muted">
              Name
            </th>
            <th className="px-4 py-3 text-left text-sm font-medium text-muted">
              Category
            </th>
            <th className="px-4 py-3 text-left text-sm font-medium text-muted">
              Size
            </th>
            <th className="px-4 py-3 text-left text-sm font-medium text-muted">
              Modified
            </th>
            <th className="px-4 py-3 text-center text-sm font-medium text-muted">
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
                className="cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-sage-light/40"
                onClick={() => onOpenPreview(file)}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <FileTypeIcon extension={file.extension} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink" title={file.name}>
                        {file.name}
                      </p>
                      <p className="text-xs text-muted">
                        {file.extension || 'unknown'}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-block max-w-[140px] truncate rounded-full bg-sage-light px-2 py-0.5 align-middle text-xs text-sage-deep">
                    {category?.name || 'Unknown'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm text-muted">
                    {formatBytes(file.size_bytes)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm text-muted">
                    {formatDate(file.modified_at)}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <FavoriteButton
                    isFavorite={isFavorite(file.id)}
                    onToggle={() => onToggleFavorite(file.id)}
                    className="mx-auto"
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {files.length === 0 && (
        <div className="py-12 text-center">
          <p className="text-muted">No files found</p>
        </div>
      )}
    </div>
  )
}
