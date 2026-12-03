import { convertFileSrc } from '@tauri-apps/api/core'
import type { FileRecord } from '../../types'

interface ImagePreviewProps {
  file: FileRecord
  zoom: number
}

export function ImagePreview({ file, zoom }: ImagePreviewProps) {
  const fileUrl = convertFileSrc(file.path)

  return (
    <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900 overflow-auto">
      <div className="relative" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center' }}>
        <img
          src={fileUrl}
          alt={file.name}
          className="max-w-full max-h-full object-contain"
          onError={(e) => {
            e.currentTarget.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iI2YzZjRmNiIvPjx0ZXh0IHg9IjUwIiB5PSI1MCIgZm9udC1zaXplPSIxMiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iIzZiNzI4MCI+SW1hZ2U8L3RleHQ+PC9zdmc+'
          }}
        />
      </div>
    </div>
  )
}
