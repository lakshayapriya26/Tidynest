import { useState } from 'react'
import { Music } from 'lucide-react'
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
      <div className="flex flex-1 flex-col items-center justify-center bg-page p-8">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blush/70 text-[#96655C]">
          <Music size={30} strokeWidth={1.6} aria-hidden="true" />
        </div>
        <h3 className="mb-2 text-lg font-semibold text-ink">
          Unable to load audio
        </h3>
        <p className="text-sm text-muted">{error}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-page p-8">
      <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-sage-light/60 text-sage-deep">
        <Music size={30} strokeWidth={1.6} aria-hidden="true" />
      </div>
      <h3 className="mb-2 text-xl font-semibold text-ink">
        {file.name}
      </h3>
      <audio
        src={fileUrl}
        controls
        className="mt-4 w-full max-w-md"
        preload="metadata"
        onError={() => setError('The file could not be loaded. It may be unsupported, corrupted, or no longer accessible.')}
      >
        Your browser does not support the audio tag.
      </audio>
    </div>
  )
}
