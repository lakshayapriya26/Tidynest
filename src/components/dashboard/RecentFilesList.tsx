import { formatBytes, formatDate } from '../../lib/utils'
import type { FileRecord } from '../../types'

interface RecentFilesListProps {
  files: FileRecord[]
}

export function RecentFilesList({ files }: RecentFilesListProps) {
  return (
    <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
      <h3 className="text-lg font-semibold text-gray-50 mb-4">
        Recent Files
      </h3>
      
      {files.length === 0 ? (
        <p className="text-gray-400 text-sm">No recent files</p>
      ) : (
        <div className="space-y-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-slate-850 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-300 truncate">
                  {file.name}
                </p>
                <p className="text-xs text-gray-500">
                  {formatDate(file.modified_at)}
                </p>
              </div>
              <div className="text-right ml-4">
                <p className="text-sm text-gray-400">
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
