import { formatBytes } from '../../lib/utils'
import type { FileRecord } from '../../types'

interface LargestFilesListProps {
  files: FileRecord[]
}

export function LargestFilesList({ files }: LargestFilesListProps) {
  return (
    <div className="largest-files-list rounded-2xl border border-line bg-surface p-6 shadow-card">
      <h3 className="mb-4 text-lg font-semibold text-ink">
        Largest Files
      </h3>

      {files.length === 0 ? (
        <p className="text-sm text-muted">No files</p>
      ) : (
        <div className="space-y-1">
          {files.map((file, index) => (
            <div
              key={file.id}
              className="flex items-center justify-between rounded-xl px-3 py-2 transition-colors hover:bg-sage-light/40"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="w-8 rounded-lg bg-blush px-1 text-center text-sm font-bold text-[#96655C]">
                  #{index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="largest-file-name truncate text-sm font-medium text-ink">
                    {file.name}
                  </p>
                  <p className="largest-file-detail text-xs text-muted">
                    {file.extension || 'unknown'}
                  </p>
                </div>
              </div>
              <div className="ml-4 text-right">
                <p className="rounded-lg bg-beige px-2 py-1 text-sm font-medium text-[#8A6D3B]">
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
