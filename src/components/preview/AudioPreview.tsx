import { useState } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import type { FileRecord } from '../../types'

interface AudioPreviewProps {
  file: FileRecord
}

export function AudioPreview({ file }: AudioPreviewProps) {
  const [error, setError] = useState<string | null>(null)
  const fileUrl = convertFileSrc(file.path)

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-gray-100 dark:bg-gray-900 p-8">
        <div className="text-6xl mb-4">🎵</div>
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
          Unable to load audio
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">{error}</p>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-gray-100 dark:bg-gray-900 p-8">
      <div className="text-6xl mb-6">🎵</div>
      <h3 className="text-xl font-semibold text-gray-800 dark:text-gray-200 mb-2">
        {file.name}
      </h3>
      <audio
        src={fileUrl}
        controls
        className="w-full max-w-md mt-4"
        preload="metadata"
        onError={() => setError('The file could not be loaded. It may be unsupported, corrupted, or no longer accessible.')}
      >
        Your browser does not support the audio tag.
      </audio>
    </div>
  )
}
