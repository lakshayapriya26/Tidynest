import { convertFileSrc } from '@tauri-apps/api/core'
import type { FileRecord } from '../../types'

interface VideoPreviewProps {
  file: FileRecord
}

export function VideoPreview({ file }: VideoPreviewProps) {
  const fileUrl = convertFileSrc(file.path)

  return (
    <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900">
      <video
        src={fileUrl}
        controls
        className="max-w-full max-h-full"
        preload="metadata"
      >
        Your browser does not support the video tag.
      </video>
    </div>
  )
}
