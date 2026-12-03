import { convertFileSrc } from '@tauri-apps/api/core'
import type { FileRecord } from '../../types'

interface AudioPreviewProps {
  file: FileRecord
}

export function AudioPreview({ file }: AudioPreviewProps) {
  const fileUrl = convertFileSrc(file.path)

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
      >
        Your browser does not support the audio tag.
      </audio>
    </div>
  )
}
