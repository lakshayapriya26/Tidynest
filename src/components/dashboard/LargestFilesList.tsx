import { formatBytes } from '../../lib/utils'
import type { FileRecord } from '../../types'

interface LargestFilesListProps {
  files: FileRecord[]
}

export function LargestFilesList({ files }: LargestFilesListProps) {
  return (
    <div className="largest-files-list bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-6">
      <h3 className="text-lg font-semibold text-gray-50 mb-4">
        Largest Files
      </h3>
      
      {files.length === 0 ? (
        <p className="text-gray-400 text-sm">No files</p>
      ) : (
        <div className="space-y-2">
          {files.map((file, index) => (
            <div
              key={file.id}
              className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-slate-850 transition-colors"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="w-8 rounded bg-[#500724] px-1 text-center text-sm font-bold">
                  <span className="text-[#FBCFE8]">#</span>
                  <span className="text-[#F9A8D4]">{index + 1}</span>
                </span>
                <div className="flex-1 min-w-0">
                  <p className="largest-file-name truncate text-sm font-medium text-[#F8FAFC]">
                    {file.name}
                  </p>
                  <p className="largest-file-detail text-xs text-[#CBD5E1]">
                    {file.extension || 'unknown'}
                  </p>
                </div>
              </div>
              <div className="text-right ml-4">
                <p className="rounded bg-[#500724] px-2 py-1 text-sm font-medium text-[#F9A8D4]">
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
