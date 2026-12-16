import { formatBytes, formatDate } from '../../lib/utils'
import type { FileRecord } from '../../types'

interface RecentFilesListProps {
  files: FileRecord[]
}

export function RecentFilesList({ files }: RecentFilesListProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <h3 className="mb-4 text-lg font-semibold text-ink">
        Recent Files
      </h3>

      {files.length === 0 ? (
        <p className="text-sm text-muted">No recent files</p>
      ) : (
        <div className="space-y-1">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between rounded-xl px-3 py-2 transition-colors hover:bg-sage-light/40"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">
                  {file.name}
                </p>
                <p className="text-xs text-muted">
                  {formatDate(file.modified_at)}
                </p>
              </div>
              <div className="ml-4 text-right">
                <p className="text-sm text-muted">
                  {formatBytes(file.size_bytes)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
