import { useState } from 'react'
import { Film } from 'lucide-react'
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
      <div className="flex flex-1 items-center justify-center bg-page">
        <div className="p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-beige text-[#8A6D3B]">
            <Film size={30} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h3 className="mb-2 text-lg font-semibold text-ink">
            Unable to load video
          </h3>
          <p className="text-sm text-muted">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-page">
      <video
        src={fileUrl}
        controls
        className="max-h-full max-w-full"
        preload="metadata"
        onError={() => setError('The file could not be loaded. It may be unsupported, corrupted, or no longer accessible.')}
      >
        Your browser does not support the video tag.
      </video>
    </div>
  )
}
