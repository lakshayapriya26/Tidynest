import { useState } from 'react'
import { ImageOff } from 'lucide-react'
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
      <div className="flex flex-1 items-center justify-center overflow-auto bg-page">
        <div className="p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blush/70 text-[#96655C]">
            <ImageOff size={30} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h3 className="mb-2 text-lg font-semibold text-ink">
            Unable to load image
          </h3>
          <p className="text-sm text-muted">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center justify-center overflow-auto bg-page">
      <div className="relative" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center' }}>
        <img
          src={fileUrl}
          alt={file.name}
          className="max-h-full max-w-full object-contain"
          onError={() => setError('The file could not be loaded. It may be unsupported, corrupted, or no longer accessible.')}
        />
      </div>
    </div>
  )
}
