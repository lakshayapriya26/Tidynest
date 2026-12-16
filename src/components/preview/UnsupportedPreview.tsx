import { FileQuestion } from 'lucide-react'
import { FileTypeIcon } from '../ui/FileTypeIcon'
import type { FileRecord } from '../../types'

interface UnsupportedPreviewProps {
  file: FileRecord
}

export function UnsupportedPreview({ file }: UnsupportedPreviewProps) {
  return (
    <div className="flex flex-1 items-center justify-center bg-page">
      <div className="p-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-line/70 text-muted">
          {file.extension ? (
            <FileTypeIcon extension={file.extension} size="lg" />
          ) : (
            <FileQuestion size={30} strokeWidth={1.6} aria-hidden="true" />
          )}
        </div>
        <h3 className="mb-2 text-xl font-semibold text-ink">
          Preview Not Available
        </h3>
        <p className="mb-4 text-muted">
          This file type ({file.extension || 'unknown'}) is not supported for preview
        </p>
        <p className="text-sm text-muted">
          You can still open the file with its default application
        </p>
      </div>
    </div>
  )
}
