import { useState } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import type { FileRecord } from '../../types'

interface VideoPreviewProps {
  file: FileRecord
}

export function VideoPreview({ file }: VideoPreviewProps) {
  const [error, setError] = useState<string | null>(null)
  const fileUrl = convertFileSrc(file.path)

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <div className="text-center p-8">
          <div className="text-6xl mb-4">🎬</div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
            Unable to load video
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900">
      <video
        src={fileUrl}
        controls
        className="max-w-full max-h-full"
        preload="metadata"
        onError={() => setError('The file could not be loaded. It may be unsupported, corrupted, or no longer accessible.')}
      >
        Your browser does not support the video tag.
      </video>
    </div>
  )
}
