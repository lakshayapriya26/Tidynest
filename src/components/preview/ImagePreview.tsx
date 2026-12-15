import { useState } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import type { FileRecord } from '../../types'

interface ImagePreviewProps {
  file: FileRecord
  zoom: number
}

export function ImagePreview({ file, zoom }: ImagePreviewProps) {
  const [error, setError] = useState<string | null>(null)
  const fileUrl = convertFileSrc(file.path)

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900 overflow-auto">
        <div className="text-center p-8">
          <div className="text-6xl mb-4">🖼️</div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
            Unable to load image
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900 overflow-auto">
      <div className="relative" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center' }}>
        <img
          src={fileUrl}
          alt={file.name}
          className="max-w-full max-h-full object-contain"
          onError={() => setError('The file could not be loaded. It may be unsupported, corrupted, or no longer accessible.')}
        />
      </div>
    </div>
  )
}
