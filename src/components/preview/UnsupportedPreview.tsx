import type { FileRecord } from '../../types'

interface UnsupportedPreviewProps {
  file: FileRecord
}

export function UnsupportedPreview({ file }: UnsupportedPreviewProps) {
  return (
    <div className="flex-1 flex items-center justify-center bg-slate-900">
      <div className="text-center p-8">
        <div className="text-6xl mb-4">📁</div>
        <h3 className="text-xl font-semibold text-gray-50 mb-2">
          Preview Not Available
        </h3>
        <p className="text-gray-400 mb-4">
          This file type ({file.extension || 'unknown'}) is not supported for preview
        </p>
        <p className="text-sm text-gray-500">
          You can still open the file with its default application
        </p>
      </div>
    </div>
  )
}
